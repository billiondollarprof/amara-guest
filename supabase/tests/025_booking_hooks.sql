-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 025_booking_hooks.sql: each hotel's key for its booking system, and the
-- messages it sends (20261215170000_booking_hooks, 20261215170100, BUILD
-- B.3). Only admin access makes or stops a key, only for a hotel; the key is
-- shown once and kept only as a fingerprint; a new key stops the old one;
-- only the Worker sends a message; a booking, a change, a repeat, a clash,
-- a cancel, a check in, a walk-in and a check out each do what they say,
-- once; a key acts for its own hotel only, and leaves nothing open after;
-- the list of messages holds no name; a flood is turned away. Made up
-- people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'owner-j@test.amara'),
  ('00000000-0000-0000-0000-0000000000d2', 'kitchen-j@test.amara'),
  ('00000000-0000-0000-0000-0000000000d3', 'owner-k@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select set_config('test.j', public.create_venue('Hotel J')::text, true);
select set_config('test.jr', public.create_venue('Restaurant J', 'restaurant', 'Africa/Lagos')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
select set_config('test.k', public.create_venue('Hotel K')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.j')::uuid, '00000000-0000-0000-0000-0000000000d2', 'kitchen');
insert into public.rooms (venue_id, number) values
  (current_setting('test.j')::uuid, '201'), (current_setting('test.j')::uuid, '202'),
  (current_setting('test.j')::uuid, '203'), (current_setting('test.k')::uuid, '901'),
  -- Both hotels have a room 777, hotel K's made first.
  (current_setting('test.k')::uuid, '777'), (current_setting('test.j')::uuid, '777');
select set_config('test.r202', id::text, true) from public.rooms
where venue_id = current_setting('test.j')::uuid and number = '202';
select set_config('test.today', private.venue_today(current_setting('test.j')::uuid)::text, true);
create function pg_temp.d(n int) returns text language sql as $$
  select (current_setting('test.today')::date + n)::text $$;
create function pg_temp.fp(k text) returns text language sql as $$
  select encode(sha256(convert_to(k, 'UTF8')), 'hex') $$;
create function pg_temp.send(k text, body jsonb) returns text language sql as $$
  select public.hook_event(pg_temp.fp(k), body) ->> 'result' $$;
-- Sends one message and fails the test unless the answer is the one wanted.
create function pg_temp.expect(k text, body jsonb, want text) returns void
language plpgsql as $$
declare got text := pg_temp.send(k, body);
begin
  if got is distinct from want then
    raise exception 'FAIL: % answered %, not %', body ->> 'event', got, want;
  end if;
end $$;
grant execute on function pg_temp.d(int), pg_temp.fp(text), pg_temp.send(text, jsonb),
  pg_temp.expect(text, jsonb, text)
  to authenticated, service_role, anon;

-- ===== 1. Making a key ========================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
do $$
begin
  begin perform private.hook_key_new(current_setting('test.j')::uuid);
    raise exception 'FAIL 1: kitchen staff made a key';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
do $$
begin
  begin perform private.hook_key_new(current_setting('test.jr')::uuid);
    raise exception 'FAIL 1: a restaurant was given a booking key';
  exception when invalid_parameter_value then null; end;
end $$;
select set_config('test.old', private.hook_key_new(current_setting('test.j')::uuid), true);
select set_config('test.key', private.hook_key_new(current_setting('test.j')::uuid), true);
do $$
begin
  if current_setting('test.key') !~ '^agh_[0-9a-f]{64}$' then
    raise exception 'FAIL 1: the key does not look right';
  end if;
  if (select count(*) from public.venue_hook_keys
      where venue_id = current_setting('test.j')::uuid and stopped_at is null) <> 1 then
    raise exception 'FAIL 1: the hotel does not have exactly one working key';
  end if;
  begin perform key_hash from public.venue_hook_keys;
    raise exception 'FAIL 1: staff can read the key''s fingerprint';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.venue_hook_keys
             where key_hash = current_setting('test.key') or key_hint = current_setting('test.key')) then
    raise exception 'FAIL 1: the key itself was kept';
  end if;
  if not exists (select 1 from public.venue_hook_keys
                 where key_hash = pg_temp.fp(current_setting('test.key'))
                   and key_hint = right(current_setting('test.key'), 4)) then
    raise exception 'FAIL 1: the fingerprint or the hint is wrong';
  end if;
end $$;
\echo 'PASS 1: admin access makes a key, for a hotel only; kept as a fingerprint; a new one stops the old'

-- ===== 2. Only the Worker sends a message =====================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
do $$
begin
  begin perform public.hook_event(pg_temp.fp(current_setting('test.key')), '{"event":"cancel","id":"X"}');
    raise exception 'FAIL 2: a signed in person sent a booking system message';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform public.hook_event(pg_temp.fp(current_setting('test.key')), '{"event":"cancel","id":"X"}');
    raise exception 'FAIL 2: somebody not signed in sent a message';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'PASS 2: only the Worker sends a message'

-- ===== 3. Bookings: new, the same again, changed, refused =====================
-- The Worker has nobody signed in.
set local request.jwt.claims to '{}';
set local role service_role;
do $$
declare k text := current_setting('test.key');
        j uuid := current_setting('test.j')::uuid;
begin
  perform pg_temp.expect(current_setting('test.old'), '{"event":"cancel","id":"X"}', 'unknown_key');
  perform pg_temp.expect('agh_' || repeat('0', 64), '{"event":"cancel","id":"X"}', 'unknown_key');
  perform pg_temp.expect(k, '{"event":"party","id":"X"}', 'bad_event');
  perform pg_temp.expect(k, '{"event":"booking"}', 'bad_id');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R1', 'name', 'Ada Test',
    'room', '201', 'arrives', 'next tuesday', 'leaves', pg_temp.d(2)), 'bad_days');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R1', 'name', 'Ada Test',
    'room', '999', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2)), 'unknown_room');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R1', 'name', ' ',
    'room', '201', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2)), 'bad_name');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R1', 'name', 'Ada Test',
    'phone', '12', 'room', '201', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2)), 'bad_phone');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R1', 'name', 'Ada Test',
    'room', '201', 'arrives', pg_temp.d(-3), 'leaves', pg_temp.d(2)), 'bad_days');
  if exists (select 1 from public.bookings where venue_id = j) then
    raise exception 'FAIL 3: a refused message left a booking behind';
  end if;
  perform pg_temp.expect(k, jsonb_build_object('event', 'Booking', 'id', ' R1 ', 'name', ' Ada   Test ',
    'phone', '0803 000 0001', 'room', '201', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(3)), 'ok');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R1', 'name', 'Ada Test',
    'phone', '+2348030000001', 'room', '201', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(3)), 'same');
  if (select count(*) from public.bookings where venue_id = j) <> 1
     or not exists (select 1 from public.bookings where venue_id = j and source = 'webhook'
                    and external_ref = 'R1' and guest_name = 'Ada Test'
                    and guest_phone = '+2348030000001' and status = 'booked') then
    raise exception 'FAIL 3: the booking was not kept once, tidied, from the booking system';
  end if;
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R1', 'name', 'Ada Test',
    'room', '202', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(4)), 'ok');
  if not exists (select 1 from public.bookings b
                 where b.external_ref = 'R1' and b.room_id = current_setting('test.r202')::uuid
                   and b.leaves_on = current_setting('test.today')::date + 4) then
    raise exception 'FAIL 3: a change of room and days was not saved';
  end if;
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R2', 'name', 'Bola Test',
    'room', '202', 'arrives', pg_temp.d(2), 'leaves', pg_temp.d(3)), 'room_booked');
end $$;
reset role;
\echo 'PASS 3: a booking is made once, tidied, changed by its id; bad or clashing ones are refused'

-- ===== 4. Check in, check out, cancel, walk-in ================================
set local role service_role;
do $$
declare k text := current_setting('test.key');
begin
  perform pg_temp.expect(k, '{"event":"check_in","id":"R1"}', 'not_today');
  perform pg_temp.expect(k, '{"event":"check_out","id":"R1"}', 'not_today');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R3', 'name', 'Chidi Test',
    'room', '203', 'arrives', pg_temp.d(0), 'leaves', pg_temp.d(2)), 'ok');
  perform pg_temp.expect(k, '{"event":"check_in","id":"R3"}', 'ok');
  perform pg_temp.expect(k, '{"event":"check_in","id":"R3"}', 'already');
  if (select count(*) from public.stays s join public.bookings b on b.stay_id = s.id
      where b.external_ref = 'R3' and s.checked_out_at is null
        and s.expected_checkout = current_setting('test.today')::date + 2) <> 1 then
    raise exception 'FAIL 4: the stay is not open once with the booking''s checkout day';
  end if;
  perform pg_temp.expect(k, '{"event":"check_out","id":"R3"}', 'ok');
  perform pg_temp.expect(k, '{"event":"check_out","id":"R3"}', 'already');
  perform pg_temp.expect(k, '{"event":"cancel","id":"R1"}', 'ok');
  perform pg_temp.expect(k, '{"event":"cancel","id":"R1"}', 'already');
  perform pg_temp.expect(k, '{"event":"check_in","id":"R1"}', 'closed');
  perform pg_temp.expect(k, '{"event":"cancel","id":"R3"}', 'closed');
  perform pg_temp.expect(k, '{"event":"cancel","id":"NOPE"}', 'unknown_booking');
  perform pg_temp.expect(k, '{"event":"check_in","id":"NOPE"}', 'unknown_booking');
  perform pg_temp.expect(k, jsonb_build_object('event', 'check_in', 'id', 'W1', 'name', 'Dayo Test',
    'room', '201', 'leaves', pg_temp.d(1)), 'ok');
  if not exists (select 1 from public.bookings where external_ref = 'W1'
                 and status = 'checked_in' and arrives_on = current_setting('test.today')::date) then
    raise exception 'FAIL 4: a walk-in from the booking system was not booked and checked in';
  end if;
end $$;
reset role;
\echo 'PASS 4: check in, check out and cancel each work once; a walk-in is booked and checked in'

-- ===== 5. A key acts for its own hotel only, and leaves nothing open ==========
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
select set_config('test.kkey', private.hook_key_new(current_setting('test.k')::uuid), true);
reset role;
-- The Worker has nobody signed in.
set local request.jwt.claims to '{}';
set local role service_role;
do $$
declare k text := current_setting('test.key');
begin
  perform pg_temp.expect(current_setting('test.kkey'), jsonb_build_object('event', 'booking',
    'id', 'R2', 'name', 'Efe Test', 'room', '901', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2)), 'ok');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R9', 'name', 'Efe Test',
    'room', '901', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2)), 'unknown_room');
  perform pg_temp.expect(k, jsonb_build_object('event', 'booking', 'id', 'R7', 'name', 'Efe Test',
    'room', '777', 'arrives', pg_temp.d(1), 'leaves', pg_temp.d(2)), 'ok');
  if not exists (select 1 from public.bookings b join public.rooms r on r.id = b.room_id
                 where b.external_ref = 'R7' and b.venue_id = current_setting('test.j')::uuid
                   and r.venue_id = current_setting('test.j')::uuid) then
    raise exception 'FAIL 5: room 777 was not hotel J''s own';
  end if;
  perform pg_temp.expect(k, '{"event":"cancel","id":"R2"}', 'unknown_booking');
  if (select status from public.bookings where venue_id = current_setting('test.k')::uuid
      and external_ref = 'R2') <> 'booked' then
    raise exception 'FAIL 5: hotel K''s booking was changed by hotel J';
  end if;
  if coalesce(current_setting('amara.hook_venue', true), '') <> ''
     or private.is_member(current_setting('test.j')::uuid)
     or private.works_desk(current_setting('test.j')::uuid) then
    raise exception 'FAIL 5: the hotel was left open after the message';
  end if;
end $$;
reset role;
\echo 'PASS 5: a key acts for its own hotel only, and nothing stays open after'

-- ===== 6. The list of messages, the log, a flood, a stopped key ===============
do $$
declare j uuid := current_setting('test.j')::uuid;
begin
  if exists (select 1 from public.hook_events
             where external_ref ~* '(ada|bola|chidi|dayo|efe)' or result ~* 'test') then
    raise exception 'FAIL 6: a guest''s name reached the list of messages';
  end if;
  if (select count(*) from public.hook_events where venue_id = j and result = 'unknown_room') < 1
     or (select count(*) from public.hook_events where venue_id = j and event = 'unknown') < 1 then
    raise exception 'FAIL 6: refused messages were not listed';
  end if;
  if not exists (select 1 from public.activity_log where venue_id = j and action = 'booking_made'
                 and actor_id is null) then
    raise exception 'FAIL 6: a booking from the booking system was not logged';
  end if;
  insert into public.hook_events (venue_id, event, external_ref, result)
  select j, 'cancel', 'F' || n, 'unknown_booking' from generate_series(1, 120) n;
end $$;
set local role service_role;
do $$
begin
  if pg_temp.send(current_setting('test.key'), '{"event":"cancel","id":"F0"}') <> 'busy' then
    raise exception 'FAIL 6: a flood of messages was not turned away';
  end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
do $$
begin
  if exists (select 1 from public.hook_events where venue_id = current_setting('test.j')::uuid)
     or exists (select 1 from public.venue_hook_keys where venue_id = current_setting('test.j')::uuid) then
    raise exception 'FAIL 6: hotel K sees hotel J''s messages or keys';
  end if;
  begin perform private.hook_key_stop(current_setting('test.j')::uuid);
    raise exception 'FAIL 6: hotel K stopped hotel J''s key';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select private.hook_key_stop(current_setting('test.j')::uuid);
reset role;
set local role service_role;
do $$
begin
  if pg_temp.send(current_setting('test.key'), '{"event":"cancel","id":"F0"}') <> 'unknown_key' then
    raise exception 'FAIL 6: a stopped key still works';
  end if;
end $$;
reset role;
\echo 'PASS 6: messages listed without names, logged, a flood turned away, a stopped key dead'

rollback;
