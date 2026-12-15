-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215130000_bookings.sql: bookings in the database (BUILD B.1,
-- OPEN.md 38).
--
--   bookings            one row per booking: the guest's name and phone,
--                       the room, the day they arrive and the day they
--                       leave, where it came from, and what became of it
--                       (booked, checked in, cancelled)
--   private.venue_today the venue's own date today, in its time zone
--   private.room_clash  why a room cannot be had for some days, or null
--   book                make a booking
--   booking_change      change its guest, room or days
--   booking_cancel      cancel it (kept, never deleted)
--   booking_check_in    check the guest in from the booking: nothing typed
--                       again, and the stay's checkout day is the day the
--                       booking ends
--   rooms_free          the rooms that can be had for some days
-- Check in and the checkout day respect bookings in the next migration,
-- 20261215130100_bookings_desk.sql.
--
-- The days: a booking holds the nights from the day they arrive up to the
-- day they leave, so one guest may leave a room on the morning another
-- arrives. A guest in the room holds it until their checkout day, or, with
-- no checkout day set, until tomorrow.
--
-- Why: Anthony, 2026-12-14 and 2026-12-15: "Booking is more important."
-- The system knows which rooms are booked, which are taken by a guest
-- checked in, and when each guest leaves; a booked or occupied room is
-- not offered for those days. A booking holds the guest's name and phone,
-- the room (the number is enough: its type comes from the room), when they
-- arrive and when they leave (when their paid time runs out, unless they
-- extend). On arrival the front desk taps Check in on the booking.
--
-- Never: let one venue see another's bookings; book a room twice for the
-- same night; delete a booking (it is history); name a guest in the
-- activity log; let a booking reach a room of another venue.
-- =============================================================================

-- ===== 1. The venue's own today ================================================
create function private.venue_today(p_venue_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone v.timezone)::date from public.venues v where v.id = p_venue_id;
$$;
revoke all on function private.venue_today(uuid) from public, anon, authenticated;
grant execute on function private.venue_today(uuid) to authenticated, service_role;

-- ===== 2. bookings =============================================================
create table public.bookings (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references public.venues (id) on delete cascade,
  room_id       uuid not null references public.rooms (id),
  guest_name    text not null check (char_length(guest_name) between 1 and 80),
  guest_phone   text check (guest_phone is null or guest_phone ~ '^\+[1-9][0-9]{7,14}$'),
  arrives_on    date not null,
  leaves_on     date not null,
  -- Typed by staff today; a booking website or the hotel's system later
  -- (BUILD B.3), which may send its own reference.
  source        text not null default 'front_desk'
                check (source in ('front_desk', 'website', 'webhook')),
  external_ref  text check (external_ref is null or char_length(external_ref) between 1 and 120),
  status        text not null default 'booked'
                check (status in ('booked', 'checked_in', 'cancelled')),
  stay_id       uuid,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  cancelled_at  timestamptz,
  cancelled_by  uuid references auth.users (id) on delete set null,
  check (leaves_on > arrives_on and leaves_on <= arrives_on + 366),
  check ((status = 'checked_in') = (stay_id is not null)),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  -- The stay is always this venue's.
  foreign key (stay_id, venue_id) references public.stays (id, venue_id)
);
create index bookings_room_days_idx on public.bookings (room_id, arrives_on, leaves_on)
  where status = 'booked';
create index bookings_venue_days_idx on public.bookings (venue_id, arrives_on);
create unique index bookings_external_ref_unique on public.bookings (venue_id, source, external_ref)
  where external_ref is not null;

-- ===== 3. Why a room cannot be had for some days ===============================
-- 'room_booked' when another booking holds any of those nights,
-- 'room_occupied' when a guest in the room still holds one, else null.
-- p_except: a booking being changed, which does not clash with itself.
create function private.room_clash(
  p_room_id uuid, p_arrives date, p_leaves date, p_except uuid default null
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_today date;
begin
  select venue_id into v_venue from public.rooms where id = p_room_id;
  v_today := private.venue_today(v_venue);
  if exists (
    select 1 from public.bookings b
    where b.room_id = p_room_id and b.status = 'booked'
      and b.id is distinct from p_except
      and b.arrives_on < p_leaves and b.leaves_on > p_arrives
  ) then
    return 'room_booked';
  end if;
  if exists (
    select 1 from public.stays s
    where s.room_id = p_room_id and s.checked_out_at is null
      and p_arrives < greatest(coalesce(s.expected_checkout, v_today + 1), v_today + 1)
  ) then
    return 'room_occupied';
  end if;
  return null;
end;
$$;
revoke all on function private.room_clash(uuid, date, date, uuid) from public, anon, authenticated;
grant execute on function private.room_clash(uuid, date, date, uuid) to authenticated, service_role;

-- ===== 4. The checks a booking's answers share =================================
-- Returns the tidied name and phone. Raises in plain codes the screens read.
create function private.booking_answers(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text,
  p_arrives date, p_leaves date, p_old_arrives date default null,
  out name text, out phone text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.venue_today(p_venue_id);
begin
  name := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  phone := private.clean_phone(p_phone);
  if char_length(name) not between 1 and 80 then
    raise exception 'guest_name' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_phone, '')), '') is not null and phone is null then
    raise exception 'guest_phone' using errcode = '22023';
  end if;
  if p_arrives is null or p_leaves is null or p_leaves <= p_arrives then
    raise exception 'booking_days' using errcode = '22023';
  end if;
  -- Not in the past (a booking already made may keep its first day), not
  -- more than two years ahead, and not longer than a year.
  if (p_arrives < v_today and p_arrives is distinct from p_old_arrives)
     or p_arrives > v_today + 730 or p_leaves > p_arrives + 366 then
    raise exception 'booking_days' using errcode = '22023';
  end if;
  -- The room is this venue's and in use. Locked, so two desks booking the
  -- same room at the same moment wait for each other.
  perform 1 from public.rooms
  where id = p_room_id and venue_id = p_venue_id and archived_at is null
  for update;
  if not found then
    raise exception 'That room is not available' using errcode = '22023';
  end if;
end;
$$;
revoke all on function private.booking_answers(uuid, uuid, text, text, date, date, date)
  from public, anon, authenticated;

-- ===== 5. Book =================================================================
create function private.book(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text,
  p_arrives date, p_leaves date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  a       record;
  v_clash text;
  v_id    uuid;
begin
  if not private.works_desk(p_venue_id) then
    raise exception 'Only front desk or admin access can do this' using errcode = '42501';
  end if;
  select * into a from private.booking_answers(p_venue_id, p_room_id, p_name, p_phone,
                                               p_arrives, p_leaves);
  v_clash := private.room_clash(p_room_id, p_arrives, p_leaves);
  if v_clash is not null then
    raise exception '%', v_clash using errcode = '23505';
  end if;
  insert into public.bookings (venue_id, room_id, guest_name, guest_phone,
                               arrives_on, leaves_on, created_by)
  values (p_venue_id, p_room_id, a.name, a.phone, p_arrives, p_leaves, v_user)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'booking_made', 'bookings', v_id::text);
  return v_id;
end;
$$;

-- ===== 6. Change, cancel ======================================================
-- The booking's row, locked, still booked, and the person may work the desk.
create function private.booking_open(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings%rowtype;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null or not private.is_member(b.venue_id) then
    raise exception 'booking_not_here' using errcode = '22023';
  end if;
  if not private.works_desk(b.venue_id) then
    raise exception 'Only front desk or admin access can do this' using errcode = '42501';
  end if;
  if b.status <> 'booked' then
    raise exception 'booking_not_open' using errcode = '22023';
  end if;
  return b;
end;
$$;
revoke all on function private.booking_open(uuid) from public, anon, authenticated;

create function private.booking_change(
  p_booking_id uuid, p_room_id uuid, p_name text, p_phone text,
  p_arrives date, p_leaves date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b       public.bookings%rowtype;
  a       record;
  v_clash text;
begin
  b := private.booking_open(p_booking_id);
  select * into a from private.booking_answers(b.venue_id, p_room_id, p_name, p_phone,
                                               p_arrives, p_leaves, b.arrives_on);
  v_clash := private.room_clash(p_room_id, p_arrives, p_leaves, b.id);
  if v_clash is not null then
    raise exception '%', v_clash using errcode = '23505';
  end if;
  update public.bookings
  set room_id = p_room_id, guest_name = a.name, guest_phone = a.phone,
      arrives_on = p_arrives, leaves_on = p_leaves
  where id = b.id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (b.venue_id, (select auth.uid()), 'booking_changed', 'bookings', b.id::text);
end;
$$;

create function private.booking_cancel(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings%rowtype;
begin
  b := private.booking_open(p_booking_id);
  update public.bookings
  set status = 'cancelled', cancelled_at = now(), cancelled_by = (select auth.uid())
  where id = b.id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (b.venue_id, (select auth.uid()), 'booking_cancelled', 'bookings', b.id::text);
end;
$$;

-- ===== 7. Check in from the booking ===========================================
-- Everything comes from the booking. The stay's checkout day is the day the
-- booking ends. Only on a day the booking holds.
create function private.booking_check_in(p_booking_id uuid, p_meals jsonb default '{}'::jsonb)
returns table (stay_id uuid, visit_number integer, gold boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  b       public.bookings%rowtype;
  v_today date;
  r       record;
begin
  b := private.booking_open(p_booking_id);
  v_today := private.venue_today(b.venue_id);
  if v_today < b.arrives_on or v_today >= b.leaves_on then
    raise exception 'booking_not_today' using errcode = '22023';
  end if;
  -- check_in refuses a room booked for today; this booking is the one
  -- arriving, so it is set aside for this one call.
  perform set_config('amara.arriving_booking', b.id::text, true);
  select * into r from private.check_in(b.venue_id, b.room_id, b.guest_name, b.guest_phone,
                                        coalesce(p_meals, '{}'::jsonb));
  perform set_config('amara.arriving_booking', '', true);
  update public.stays set expected_checkout = b.leaves_on where id = r.stay_id;
  update public.bookings set status = 'checked_in', stay_id = r.stay_id where id = b.id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (b.venue_id, (select auth.uid()), 'booking_checked_in', 'bookings', b.id::text);
  return query select r.stay_id, r.visit_number, r.gold;
end;
$$;

-- ===== 8. The rooms that can be had ===========================================
create function private.rooms_free(p_venue_id uuid, p_arrives date, p_leaves date)
returns table (room_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_venue_id) then
    raise exception 'Not a member of this venue' using errcode = '42501';
  end if;
  if p_arrives is null or p_leaves is null or p_leaves <= p_arrives then
    raise exception 'booking_days' using errcode = '22023';
  end if;
  return query
    select r.id from public.rooms r
    where r.venue_id = p_venue_id and r.archived_at is null
      and private.room_clash(r.id, p_arrives, p_leaves) is null
    order by r.number;
end;
$$;

-- ===== 11. The public doors ===================================================
create function public.book(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text, p_arrives date, p_leaves date
) returns uuid
language sql security invoker set search_path = ''
as $$ select private.book(p_venue_id, p_room_id, p_name, p_phone, p_arrives, p_leaves); $$;

create function public.booking_change(
  p_booking_id uuid, p_room_id uuid, p_name text, p_phone text, p_arrives date, p_leaves date
) returns void
language sql security invoker set search_path = ''
as $$ select private.booking_change(p_booking_id, p_room_id, p_name, p_phone,
                                     p_arrives, p_leaves); $$;

create function public.booking_cancel(p_booking_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.booking_cancel(p_booking_id); $$;

create function public.booking_check_in(p_booking_id uuid, p_meals jsonb default '{}'::jsonb)
returns table (stay_id uuid, visit_number integer, gold boolean)
language sql security invoker set search_path = ''
as $$ select * from private.booking_check_in(p_booking_id, p_meals); $$;

create function public.rooms_free(p_venue_id uuid, p_arrives date, p_leaves date)
returns table (room_id uuid)
language sql security invoker set search_path = ''
as $$ select * from private.rooms_free(p_venue_id, p_arrives, p_leaves); $$;

-- ===== 12. Rights =============================================================
revoke all on public.bookings from public, anon, authenticated;
-- Staff read bookings; they change them only through the doors.
grant select on public.bookings to authenticated;
grant select, insert, update on public.bookings to service_role;

revoke all on function
  private.book(uuid, uuid, text, text, date, date),
  private.booking_change(uuid, uuid, text, text, date, date),
  private.booking_cancel(uuid),
  private.booking_check_in(uuid, jsonb),
  private.rooms_free(uuid, date, date),
  public.book(uuid, uuid, text, text, date, date),
  public.booking_change(uuid, uuid, text, text, date, date),
  public.booking_cancel(uuid),
  public.booking_check_in(uuid, jsonb),
  public.rooms_free(uuid, date, date)
  from public, anon, authenticated;
grant execute on function
  private.book(uuid, uuid, text, text, date, date),
  private.booking_change(uuid, uuid, text, text, date, date),
  private.booking_cancel(uuid),
  private.booking_check_in(uuid, jsonb),
  private.rooms_free(uuid, date, date),
  public.book(uuid, uuid, text, text, date, date),
  public.booking_change(uuid, uuid, text, text, date, date),
  public.booking_cancel(uuid),
  public.booking_check_in(uuid, jsonb),
  public.rooms_free(uuid, date, date)
  to authenticated, service_role;
grant execute on function
  private.booking_answers(uuid, uuid, text, text, date, date, date),
  private.booking_open(uuid)
  to authenticated, service_role;

-- ===== 13. RLS ================================================================
-- Bookings name guests, so they are for those who deal with guests.
alter table public.bookings enable row level security;
create policy bookings_read on public.bookings
  for select to authenticated
  using ((select private.sees_guests(venue_id)));
