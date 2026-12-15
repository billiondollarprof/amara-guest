-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215130100_bookings_desk.sql: the desk respects bookings (BUILD B.1,
-- with 20261215130000_bookings.sql).
--
--   check_in       a walk-in is refused a room booked for tonight, unless it
--                  is that booking arriving (booking_check_in)
--   set_checkout   a stay cannot run into the room's next booking
--
-- Why: Anthony, 2026-12-15: a booked or occupied room is not offered for
-- those days.
--
-- Never: change anything else in these two functions; they are word for
-- word as in 20261215050000_jobs_access.sql apart from the one check each.
-- =============================================================================

-- ===== 1. Check in: a walk-in is refused a room booked for today ==============
-- Exactly as 20261215050000_jobs_access.sql, with one check added after the
-- room is locked.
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
  -- A room booked for tonight goes to its booking (BUILD B.1), unless this
  -- is that booking arriving (booking_check_in).
  if exists (
    select 1 from public.bookings b
    where b.room_id = p_room_id and b.status = 'booked'
      and b.arrives_on <= private.venue_today(p_venue_id)
      and b.leaves_on > private.venue_today(p_venue_id)
      and b.id::text is distinct from nullif(current_setting('amara.arriving_booking', true), '')
  ) then
    raise exception 'room_booked' using errcode = '23505';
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

-- ===== 2. The checkout day: not into the room's next booking ================
-- Exactly as 20261215050000_jobs_access.sql, with one check added.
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
  -- The guest may stay on only until the room's next booking arrives.
  if p_day is not null and exists (
    select 1 from public.bookings b
    where b.room_id = v_stay.room_id and b.status = 'booked'
      and b.leaves_on > (v_stay.checked_in_at at time zone v_zone)::date
      and b.arrives_on < p_day
  ) then
    raise exception 'room_booked' using errcode = '23505';
  end if;
  update public.stays set expected_checkout = p_day where id = p_stay_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_stay.venue_id, (select auth.uid()), 'checkout_changed', 'stays', p_stay_id::text);
end;
$function$;
