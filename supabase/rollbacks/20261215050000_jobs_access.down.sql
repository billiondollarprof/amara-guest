-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261215050000_jobs_access.sql: back to owner, manager,
-- supervisor (all admin) and front desk, every member seeing guests.
-- Never on a database with real venues: the new jobs, admin access and the
-- record of who was taken off go. It stops if any new job is left (the role
-- check fails).

CREATE OR REPLACE FUNCTION private.check_in(p_venue_id uuid, p_room_id uuid, p_name text, p_phone text DEFAULT NULL::text, p_meals jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(stay_id uuid, visit_number integer, gold boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user  uuid := (select auth.uid());
  v_name  text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone text := private.clean_phone(p_phone);
  v_guest public.guests%rowtype;
  v_stay  uuid;
begin
  if not private.is_member(p_venue_id) then
    raise exception 'Not a member of this venue' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'The guest needs a name' using errcode = '22023';
  end if;
  if not private.meal_times_ok(coalesce(p_meals, '{}'::jsonb)) then
    raise exception 'Those meal times do not look right' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_phone, '')), '') is not null and v_phone is null then
    raise exception 'That phone number does not look right' using errcode = '22023';
  end if;
  -- The room must be this venue's, and not archived. Locked, so two front
  -- desks checking into one room at once cannot both pass.
  perform 1 from public.rooms
  where id = p_room_id and venue_id = p_venue_id and archived_at is null
  for update;
  if not found then
    raise exception 'That room is not available' using errcode = '22023';
  end if;
  if exists (select 1 from public.stays where room_id = p_room_id and checked_out_at is null) then
    raise exception 'room_occupied' using errcode = '23505';
  end if;

  -- The same phone is the same guest. Lock their row while counting.
  if v_phone is not null then
    select * into v_guest from public.guests
    where venue_id = p_venue_id and phone = v_phone
    for update;
  end if;
  if v_guest.id is null then
    insert into public.guests (venue_id, name, phone)
    values (p_venue_id, v_name, v_phone)
    returning * into v_guest;
  else
    -- Double tap guard: the same guest checked in seconds ago is a repeat.
    if v_guest.last_stay_at > now() - interval '30 seconds' then
      raise exception 'just_checked_in' using errcode = '23505';
    end if;
    -- The front desk may spell the name better this time.
    update public.guests set name = v_name where id = v_guest.id;
  end if;

  update public.guests
  set visit_count = visit_count + 1,
      last_stay_at = now(),
      gold_since = case
        when gold_since is null and visit_count + 1 >= 3 then now() else gold_since end
  where id = v_guest.id
  returning * into v_guest;

  insert into public.stays (venue_id, guest_id, room_id, visit_number, created_by, meal_times)
  values (p_venue_id, v_guest.id, p_room_id, v_guest.visit_count, v_user, coalesce(p_meals, '{}'::jsonb))
  returning id into v_stay;

  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'checked_in', 'stays', v_stay::text);

  return query select v_stay, v_guest.visit_count, v_guest.gold_since is not null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.check_out(p_stay_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.stays
  where id = p_stay_id and checked_out_at is null
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  update public.stays set checked_out_at = now() where id = p_stay_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'checked_out', 'stays', p_stay_id::text);
end;
$function$;

CREATE OR REPLACE FUNCTION private.record_payment(p_stay_id uuid, p_amount_minor bigint, p_method text, p_purpose text DEFAULT 'room'::text, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user  uuid := (select auth.uid());
  v_venue uuid;
  v_note  text := nullif(regexp_replace(btrim(coalesce(p_note, '')), '\s+', ' ', 'g'), '');
  v_id    uuid;
begin
  -- Lock the stay, so two taps at the same moment wait for each other.
  select venue_id into v_venue from public.stays where id = p_stay_id for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not here' using errcode = '22023';
  end if;
  -- The same amount for the same stay by the same person within 3 minutes
  -- is a double tap, not a second payment.
  if exists (
    select 1 from public.payments
    where stay_id = p_stay_id and taken_by = v_user and amount_minor = p_amount_minor
      and archived_at is null and taken_at > now() - interval '3 minutes'
  ) then
    raise exception 'just_recorded' using errcode = '23505';
  end if;
  insert into public.payments (venue_id, stay_id, amount_minor, method, purpose, note, taken_by)
  values (v_venue, p_stay_id, p_amount_minor, p_method, coalesce(p_purpose, 'room'), v_note, v_user)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, v_user, 'payment_recorded', 'payments', v_id::text);
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.set_checkout(p_stay_id uuid, p_day date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_stay public.stays%rowtype;
  v_zone text;
begin
  select * into v_stay from public.stays where id = p_stay_id for update;
  if v_stay.id is null or not private.is_member(v_stay.venue_id) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if v_stay.checked_out_at is not null then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  select timezone into v_zone from public.venues where id = v_stay.venue_id;
  if p_day is not null and (
       p_day <= (v_stay.checked_in_at at time zone v_zone)::date
       or p_day > (v_stay.checked_in_at at time zone v_zone)::date + 366) then
    raise exception 'checkout_day_out_of_range' using errcode = '22023';
  end if;
  update public.stays set expected_checkout = p_day where id = p_stay_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_stay.venue_id, (select auth.uid()), 'checkout_changed', 'stays', p_stay_id::text);
end;
$function$;


drop policy activity_log_read on public.activity_log;
create policy activity_log_read on public.activity_log
  for select to authenticated
  using ((select private.is_admin(venue_id)));
drop policy opinions_read on public.opinions;
create policy opinions_read on public.opinions
  for select to authenticated
  using ((select private.is_member(venue_id)));
drop policy payments_read on public.payments;
create policy payments_read on public.payments
  for select to authenticated
  using ((select private.is_member(venue_id)));
drop policy stays_read on public.stays;
create policy stays_read on public.stays
  for select to authenticated
  using ((select private.is_member(venue_id)));
drop policy guests_read on public.guests;
create policy guests_read on public.guests
  for select to authenticated
  using ((select private.is_member(venue_id)));

drop function private.works_desk(uuid);
drop function private.sees_guests(uuid);
drop function private.sees_all(uuid);

create or replace function private.is_admin(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(p_venue_id, array['owner', 'manager', 'supervisor'])
$$;

create or replace function private.is_member(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_role(p_venue_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

alter table public.venue_members drop constraint venue_members_admin_access_check;
alter table public.venue_members
  drop column removed_by,
  drop column removed_at,
  drop column admin_access;
alter table public.venue_members drop constraint venue_members_role_check;
alter table public.venue_members
  add constraint venue_members_role_check
  check (role in ('owner', 'manager', 'supervisor', 'front_desk'));
