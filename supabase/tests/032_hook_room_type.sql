-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 032_hook_room_type.sql: a booking that names the room type, not the room
-- (20261216110000_hook_room_type, OPEN 62). The hotel's first free room of
-- that type is chosen; a second booking gets the next; when all are taken
-- the answer is no_room_free; a type the hotel lacks is unknown_room_type;
-- another hotel's room of the same type name is never chosen; a change of
-- days keeps the room while it is free; a room number sent with its own type
-- is booked (a different type is refused, test 036); a walk-in
-- by type checks in. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000032a1', 'owner-p@test.amara'),
  ('00000000-0000-0000-0000-0000000032a2', 'owner-q@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000032a1"}';
select set_config('test.p', public.create_venue('Hotel P')::text, true);
select set_config('test.key', private.hook_key_new(current_setting('test.p')::uuid), true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000032a2"}';
select set_config('test.q', public.create_venue('Hotel Q')::text, true);
reset role;

-- Hotel P: two Deluxe rooms (302 first in the hotel's order) and a Standard.
-- Hotel Q: a Deluxe room too, which P's bookings must never reach.
with t as (
  insert into public.room_types (venue_id, name, price_minor) values
    (current_setting('test.p')::uuid, 'Deluxe', 6500000),
    (current_setting('test.p')::uuid, 'Standard', 4500000),
    (current_setting('test.q')::uuid, 'Deluxe', 9900000)
  returning id, venue_id, name
)
insert into public.rooms (venue_id, number, sort_order, room_type_id)
select venue_id, n, o, id from t
join (values ('Deluxe', 'P', '302', 1), ('Deluxe', 'P', '301', 2),
             ('Standard', 'P', '303', 3), ('Deluxe', 'Q', '901', 1)) v(tn, h, n, o)
  on v.tn = t.name and t.venue_id = current_setting('test.' || lower(v.h))::uuid;

select set_config('test.today', private.venue_today(current_setting('test.p')::uuid)::text, true);
create function pg_temp.d(n int) returns text language sql as $$
  select (current_setting('test.today')::date + n)::text $$;
create function pg_temp.send(body jsonb) returns text language sql as $$
  select public.hook_event(encode(sha256(convert_to(current_setting('test.key'), 'UTF8')), 'hex'),
                           body) ->> 'result' $$;
create function pg_temp.book(ref text, body jsonb) returns jsonb language sql as $$
  select jsonb_build_object('event', 'booking', 'id', ref, 'name', 'Ada Test') || body $$;
create function pg_temp.room_of(ref text) returns text language sql as $$
  select r.number from public.bookings b join public.rooms r on r.id = b.room_id
  where b.external_ref = ref and b.venue_id = current_setting('test.p')::uuid $$;
grant execute on function pg_temp.d(int), pg_temp.send(jsonb), pg_temp.book(text, jsonb),
  pg_temp.room_of(text) to service_role;

set local request.jwt.claims to '{}';
set local role service_role;

-- ===== 1. By type: the first free room, then the next, then none ===============
do $$
declare got text;
begin
  got := pg_temp.send(pg_temp.book('T1', jsonb_build_object('room_type', ' deluxe ',
    'arrives', pg_temp.d(1), 'leaves', pg_temp.d(3))));
  if got <> 'ok' or pg_temp.room_of('T1') <> '302' then
    raise exception 'FAIL 1: the first Deluxe booking got % in %', got, pg_temp.room_of('T1');
  end if;
  got := pg_temp.send(pg_temp.book('T2', jsonb_build_object('room_type', 'Deluxe',
    'arrives', pg_temp.d(2), 'leaves', pg_temp.d(4))));
  if got <> 'ok' or pg_temp.room_of('T2') <> '301' then
    raise exception 'FAIL 1: the second Deluxe booking got % in %', got, pg_temp.room_of('T2');
  end if;
  got := pg_temp.send(pg_temp.book('T3', jsonb_build_object('room_type', 'Deluxe',
    'arrives', pg_temp.d(2), 'leaves', pg_temp.d(3))));
  if got <> 'no_room_free' then
    raise exception 'FAIL 1: a full type answered %, and Hotel Q''s room may have been used', got;
  end if;
  if exists (select 1 from public.bookings where venue_id = current_setting('test.q')::uuid) then
    raise exception 'FAIL 1: a booking reached another hotel';
  end if;
end $$;
\echo 'PASS 1: by type, the first free room, then the next, then no_room_free; never another hotel'

-- ===== 2. Unknown type, no room at all, a room number still wins =================
do $$
declare got text;
begin
  got := pg_temp.send(pg_temp.book('T4', jsonb_build_object('room_type', 'Penthouse',
    'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2))));
  if got <> 'unknown_room_type' then raise exception 'FAIL 2: an unknown type answered %', got; end if;
  got := pg_temp.send(pg_temp.book('T4', jsonb_build_object(
    'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2))));
  if got <> 'bad_room' then raise exception 'FAIL 2: no room and no type answered %', got; end if;
  -- Room and type both sent and agreeing: that room. (Disagreeing is
  -- room_type_mismatch since 20261216170100_hook_paid, test 036.)
  got := pg_temp.send(pg_temp.book('T4', jsonb_build_object('room', '303', 'room_type', 'Standard',
    'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2))));
  if got <> 'ok' or pg_temp.room_of('T4') <> '303' then
    raise exception 'FAIL 2: the room number sent was not booked (% in %)', got, pg_temp.room_of('T4');
  end if;
end $$;
\echo 'PASS 2: an unknown type, no room at all, and the room number sent with its type'

-- ===== 3. A change of days keeps its room; a walk-in by type checks in ==========
do $$
declare got text;
begin
  got := pg_temp.send(pg_temp.book('T2', jsonb_build_object('room_type', 'Deluxe',
    'arrives', pg_temp.d(3), 'leaves', pg_temp.d(5))));
  if got <> 'ok' or pg_temp.room_of('T2') <> '301' then
    raise exception 'FAIL 3: the changed booking moved (% in %)', got, pg_temp.room_of('T2');
  end if;
  got := pg_temp.send(jsonb_build_object('event', 'check_in', 'id', 'W1', 'name', 'Bola Test',
    'room_type', 'Standard', 'leaves', pg_temp.d(4)));
  if got <> 'no_room_free' then
    raise exception 'FAIL 3: a walk-in into a full Standard answered %', got;
  end if;
  got := pg_temp.send(jsonb_build_object('event', 'check_in', 'id', 'W2', 'name', 'Bola Test',
    'room_type', 'Deluxe', 'leaves', pg_temp.d(1)));
  if got <> 'ok' or not exists (
    select 1 from public.stays s join public.rooms r on r.id = s.room_id
    where r.venue_id = current_setting('test.p')::uuid and r.number = '302'
      and s.checked_out_at is null) then
    raise exception 'FAIL 3: a walk-in by type did not check in to 302 (%)', got;
  end if;
end $$;
\echo 'PASS 3: a change of days keeps its room; a walk-in by type checks in'

reset role;
rollback;
