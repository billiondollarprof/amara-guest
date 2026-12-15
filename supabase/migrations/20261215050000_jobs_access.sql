-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215050000_jobs_access.sql: jobs, and what each job may do (BUILD A.1).
--
--   venue_members.role         now also kitchen, bar, storekeeper, housekeeping
--   venue_members.admin_access  a supervisor with this has admin access
--   venue_members.removed_at   taken off the team: kept on record, no access
--   private.has_role, is_member  ignore people taken off the team
--   private.is_admin           owner, manager, or a supervisor given admin
--                              access (a plain supervisor no longer is)
--   private.sees_all           owner, manager, supervisor: sees everything
--   private.sees_guests        those, and front desk: guests, stays, payments
--                              and Private Opinions
--   private.works_desk         admin access, or front desk: check in, check
--                              out, payments, the checkout day
--
-- Why: Anthony, 2026-12-15: "Supervisor is supposed to be able to see many
-- things that are happening, but doesn't really have edit access ... most
-- of the time is a read-only access"; "each of the job roles are able to
-- edit their own side"; "Admin is the one who can ... remove, and ... the
-- records are still inside there, so the owner can still see everything.
-- The owner has admin access." Kitchen, bar, storekeeper and housekeeping
-- get their own sides with the Inventory Tracker; until then they see the
-- venue, its rooms and its menu, and no guest's name or phone.
--
-- Never: let a plain supervisor change anything; let a job that does not
-- deal with guests read a guest's name, phone, stay or payment; let someone
-- taken off the team keep any access; delete a team member's row.
-- =============================================================================

-- ===== 1. The jobs, admin access for a supervisor, and taken off ==============
alter table public.venue_members drop constraint venue_members_role_check;
alter table public.venue_members
  add constraint venue_members_role_check
  check (role in ('owner', 'manager', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));
alter table public.venue_members
  add column admin_access boolean not null default false,
  add column removed_at timestamptz,
  add column removed_by uuid references auth.users (id) on delete set null;
-- Admin access is only ever given to a supervisor; owner and manager have it
-- by their job.
alter table public.venue_members
  add constraint venue_members_admin_access_check
  check (not admin_access or role = 'supervisor');

-- ===== 2. Taken off the team means no access at all ===========================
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
      and m.removed_at is null
  );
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
      and m.removed_at is null
  );
$$;

-- ===== 3. Who has admin access, who sees what, who works the desk =============
create or replace function private.is_admin(p_venue_id uuid)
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
      and m.removed_at is null
      and (m.role in ('owner', 'manager') or (m.role = 'supervisor' and m.admin_access))
  );
$$;

create function private.sees_all(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(p_venue_id, array['owner', 'manager', 'supervisor'])
$$;

create function private.sees_guests(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(p_venue_id, array['owner', 'manager', 'supervisor', 'front_desk'])
$$;

create function private.works_desk(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin(p_venue_id)
      or private.has_role(p_venue_id, array['front_desk'])
$$;

revoke all on function private.sees_all(uuid) from public, anon, authenticated;
revoke all on function private.sees_guests(uuid) from public, anon, authenticated;
revoke all on function private.works_desk(uuid) from public, anon, authenticated;
grant execute on function private.sees_all(uuid) to authenticated, service_role;
grant execute on function private.sees_guests(uuid) to authenticated, service_role;
grant execute on function private.works_desk(uuid) to authenticated, service_role;

-- ===== 4. Guests, stays, payments and opinions: those who deal with guests =====
drop policy guests_read on public.guests;
create policy guests_read on public.guests
  for select to authenticated
  using ((select private.sees_guests(venue_id)));

drop policy stays_read on public.stays;
create policy stays_read on public.stays
  for select to authenticated
  using ((select private.sees_guests(venue_id)));

drop policy payments_read on public.payments;
create policy payments_read on public.payments
  for select to authenticated
  using ((select private.sees_guests(venue_id)));

drop policy opinions_read on public.opinions;
create policy opinions_read on public.opinions
  for select to authenticated
  using ((select private.sees_guests(venue_id)));

-- The activity log: the owner, a manager and a supervisor see everything.
drop policy activity_log_read on public.activity_log;
create policy activity_log_read on public.activity_log
  for select to authenticated
  using ((select private.sees_all(venue_id)));

-- ===== 5. Check in, check out, payments, the checkout day: the desk ===========
-- Each function is exactly as it was, except who may: check in asks
-- works_desk; the others still answer "not here" to a stranger, and now
-- "not allowed" (42501) to a team member who may look but not change.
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
  if not private.works_desk(p_venue_id) then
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
  if not private.works_desk(v_venue) then
    raise exception 'Only front desk or admin access can do this' using errcode = '42501';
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
  if not private.works_desk(v_venue) then
    raise exception 'Only front desk or admin access can do this' using errcode = '42501';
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
  if not private.works_desk(v_stay.venue_id) then
    raise exception 'Only front desk or admin access can do this' using errcode = '42501';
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

