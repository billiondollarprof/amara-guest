-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214110000_admin_access.sql: admin access (owner, manager and the new
-- supervisor role), and meal times: breakfast, lunch and dinner.
--
--   venue_members.role   may now be 'supervisor'
--   private.is_admin     true for the owner, a manager or a supervisor. Every
--                        rule that said "owner or manager" now asks this.
--   venues.lunch_*, dinner_*   the admin's meal times, beside breakfast
--   private.meal_times_ok      what a stay's meal times may hold
--   stays.meal_times     the times the front desk typed at check in, for the
--                        meals the admin has not set
--   check_in             takes those times (p_meals)
--   tv_show              (Worker only) a meal the admin set shows the
--                        admin's time; otherwise the time typed at check in
--
-- Why: Anthony, 2026-12-14: "anybody who logs in as admin, manager
-- automatically has admin access ... a supervisor can also have admin
-- access." And: once the admin sets a meal time it is the standard and
-- the front desk cannot change it; where it is not set, the front desk
-- types it at check in (docs/state/OPEN.md request 28).
--
-- Never: let the front desk change a time the admin set (the venues update
-- rule is admin only); let a TV see another venue's or another room's
-- times; take anything but short HH:MM times in the stay's list.
-- =============================================================================

-- ===== 1. The supervisor role =================================================
alter table public.venue_members drop constraint venue_members_role_check;
alter table public.venue_members
  add constraint venue_members_role_check
  check (role in ('owner', 'manager', 'supervisor', 'front_desk'));

-- ===== 2. Who has admin access ================================================
-- One place says who runs a venue, so a new admin role is one line here.
create function private.is_admin(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(p_venue_id, array['owner', 'manager', 'supervisor'])
$$;

revoke all on function private.is_admin(uuid) from public, anon;
grant execute on function private.is_admin(uuid) to authenticated, service_role;

-- ===== 3. Every "owner or manager" rule now asks is_admin =====================
drop policy venues_update on public.venues;
create policy venues_update on public.venues
  for update to authenticated
  using ((select private.is_admin(id)))
  with check ((select private.is_admin(id)));

drop policy activity_log_read on public.activity_log;
create policy activity_log_read on public.activity_log
  for select to authenticated
  using ((select private.is_admin(venue_id)));

drop policy rooms_add on public.rooms;
create policy rooms_add on public.rooms
  for insert to authenticated
  with check ((select private.is_admin(venue_id)));

drop policy rooms_change on public.rooms;
create policy rooms_change on public.rooms
  for update to authenticated
  using ((select private.is_admin(venue_id)))
  with check ((select private.is_admin(venue_id)));

drop policy dishes_add on public.dishes;
create policy dishes_add on public.dishes
  for insert to authenticated
  with check ((select private.is_admin(venue_id)));

drop policy dishes_change on public.dishes;
create policy dishes_change on public.dishes
  for update to authenticated
  using ((select private.is_admin(venue_id)))
  with check ((select private.is_admin(venue_id)));

-- Pairing and freeing a TV, word for word as before but for the check.
create or replace function private.pair_tv(p_venue_id uuid, p_room_id uuid, p_code text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z]', '', 'g'));
  v_tries private.tv_pair_tries;
  v_device uuid;
begin
  if v_user is null or not private.is_admin(p_venue_id) then
    raise exception 'Only admin access can pair a TV' using errcode = '42501';
  end if;
  perform 1 from public.rooms
  where id = p_room_id and venue_id = p_venue_id and archived_at is null
  for update;
  if not found then
    raise exception 'That room is not available' using errcode = '22023';
  end if;

  -- Wrong codes are counted per person: 10 in 15 minutes, then a wait.
  insert into private.tv_pair_tries (user_id) values (v_user) on conflict (user_id) do nothing;
  select * into v_tries from private.tv_pair_tries where user_id = v_user for update;
  if v_tries.window_start < now() - interval '15 minutes' then
    update private.tv_pair_tries set failures = 0, window_start = now() where user_id = v_user;
    v_tries.failures := 0;
  end if;
  if v_tries.failures >= 10 then
    return 'too_many_tries';
  end if;

  select id into v_device from private.tv_devices
  where pair_code = v_code and code_expires_at > now() and room_id is null
  for update;
  if v_device is null then
    update private.tv_pair_tries set failures = failures + 1 where user_id = v_user;
    return 'wrong_code';
  end if;

  -- One TV per room: the TV already there is freed and asks for a new code.
  update private.tv_devices
  set venue_id = null, room_id = null, paired_at = null, paired_by = null
  where room_id = p_room_id;
  update private.tv_devices
  set venue_id = p_venue_id, room_id = p_room_id, paired_at = now(), paired_by = v_user,
      pair_code = null, code_expires_at = null
  where id = v_device;
  update private.tv_pair_tries set failures = 0, window_start = now() where user_id = v_user;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'tv_paired', 'rooms', p_room_id::text);
  return 'ok';
end;
$$;

create or replace function private.unpair_tv(p_room_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.rooms where id = p_room_id;
  if v_venue is null or not private.is_admin(v_venue) then
    raise exception 'Only admin access can unpair a TV' using errcode = '42501';
  end if;
  update private.tv_devices
  set venue_id = null, room_id = null, paired_at = null, paired_by = null
  where room_id = p_room_id;
  if found then
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (v_venue, auth.uid(), 'tv_unpaired', 'rooms', p_room_id::text);
  end if;
end;
$$;

-- ===== 4. Lunch and dinner beside breakfast ===================================
alter table public.venues
  add column lunch_from  time,
  add column lunch_to    time,
  add column dinner_from time,
  add column dinner_to   time;

grant update (lunch_from, lunch_to, dinner_from, dinner_to) on public.venues to authenticated;

-- ===== 5. The times typed at check in =========================================
-- An object with up to three meals, each { "from": "HH:MM", "to": "HH:MM" }:
--   { "breakfast": { "from": "06:30", "to": "10:30" } }
create function private.meal_times_ok(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'object'
     and not exists (
       select 1 from jsonb_each(p) m
       where m.key not in ('breakfast', 'lunch', 'dinner')
          or jsonb_typeof(m.value) <> 'object'
          or (select count(*) from jsonb_object_keys(m.value)) <> 2
          or jsonb_typeof(m.value -> 'from') is distinct from 'string'
          or jsonb_typeof(m.value -> 'to') is distinct from 'string'
          or (m.value ->> 'from') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
          or (m.value ->> 'to') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     )
$$;

revoke all on function private.meal_times_ok(jsonb) from public, anon;
grant execute on function private.meal_times_ok(jsonb) to authenticated, service_role;

alter table public.stays
  add column meal_times jsonb not null default '{}'::jsonb
    check (private.meal_times_ok(meal_times));

-- ===== 6. Check in, now with the meal times ===================================
-- Word for word as before, with p_meals checked and kept on the stay.
drop function public.check_in(uuid, uuid, text, text);
drop function private.check_in(uuid, uuid, text, text);

create function private.check_in(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text default null,
  p_meals jsonb default '{}'::jsonb
)
returns table (stay_id uuid, visit_number integer, gold boolean)
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.check_in(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text default null,
  p_meals jsonb default '{}'::jsonb
) returns table (stay_id uuid, visit_number integer, gold boolean)
language sql security invoker set search_path = ''
as $$ select * from private.check_in(p_venue_id, p_room_id, p_name, p_phone, p_meals); $$;

revoke all on function private.check_in(uuid, uuid, text, text, jsonb) from public, anon;
revoke all on function public.check_in(uuid, uuid, text, text, jsonb) from public, anon;
grant execute on function
  private.check_in(uuid, uuid, text, text, jsonb), public.check_in(uuid, uuid, text, text, jsonb)
  to authenticated, service_role;

-- ===== 7. What a TV is shown: the admin's time, else the room's ===============
create or replace function private.tv_show(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', ve.kind,
    'thankYouMinutes', ve.thank_you_minutes,
    'currency', ve.currency,
    'details', jsonb_build_object(
      'wifiName', ve.wifi_name,
      'wifiPassword', ve.wifi_password,
      'breakfastFrom', coalesce(to_char(ve.breakfast_from, 'HH24:MI'), s.meal_times #>> '{breakfast,from}'),
      'breakfastTo', coalesce(to_char(ve.breakfast_to, 'HH24:MI'), s.meal_times #>> '{breakfast,to}'),
      'lunchFrom', coalesce(to_char(ve.lunch_from, 'HH24:MI'), s.meal_times #>> '{lunch,from}'),
      'lunchTo', coalesce(to_char(ve.lunch_to, 'HH24:MI'), s.meal_times #>> '{lunch,to}'),
      'dinnerFrom', coalesce(to_char(ve.dinner_from, 'HH24:MI'), s.meal_times #>> '{dinner,from}'),
      'dinnerTo', coalesce(to_char(ve.dinner_to, 'HH24:MI'), s.meal_times #>> '{dinner,to}'),
      'checkoutTime', to_char(ve.checkout_time, 'HH24:MI'),
      'dial', ve.dial_numbers
    ),
    'dishes', case when ve.kind = 'restaurant' then coalesce((
      select jsonb_agg(jsonb_build_object(
               'section', d.section, 'name', d.name,
               'priceMinor', d.price_minor, 'note', d.note)
             order by d.section, d.sort_order, d.name)
      from public.dishes d
      where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
$$;

revoke all on function private.tv_show(text) from public, anon, authenticated;
grant execute on function private.tv_show(text) to service_role;
