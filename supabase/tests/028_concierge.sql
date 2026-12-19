-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 028_concierge.sql: the Concierge on the TV and the Requests for staff
-- (20261216030000_concierge, BUILD 4.2). Only the Worker asks for a TV; an
-- empty room, a restaurant, an unknown TV, a switched off kind and a bad
-- choice ask for nothing; the same thing waiting is one request; 20 an hour
-- at most; the next guest never sees the last one's; every member marks
-- done, once, logged; another hotel cannot; nobody writes directly.
-- Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'owner-c@test.amara'),
  ('00000000-0000-0000-0000-0000000000c2', 'house-c@test.amara'),
  ('00000000-0000-0000-0000-0000000000c3', 'owner-d@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select set_config('test.c', public.create_venue('Hotel C')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
select set_config('test.d', public.create_venue('Restaurant D')::text, true);
reset role;
update public.venues set kind = 'restaurant' where id = current_setting('test.d')::uuid;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.c')::uuid, '00000000-0000-0000-0000-0000000000c2', 'housekeeping');
insert into public.rooms (venue_id, number) values
  (current_setting('test.c')::uuid, '501'), (current_setting('test.c')::uuid, '502'),
  (current_setting('test.d')::uuid, 'T1');
-- TV a in room 501 (a guest staying), b in 502 (empty), e on the restaurant's screen.
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
select repeat(case number when '501' then 'c5' when '502' then 'c6' else 'c7' end, 32),
       venue_id, id, now() from public.rooms
where venue_id in (current_setting('test.c')::uuid, current_setting('test.d')::uuid);
insert into public.guests (venue_id, name, phone)
values (current_setting('test.c')::uuid, 'Guest C', '+2348030000101');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 1 from public.guests g
join public.rooms r on r.venue_id = g.venue_id and r.number = '501'
where g.venue_id = current_setting('test.c')::uuid;

-- ===== 1. Only the Worker asks for a TV; staff cannot write ===================
do $$
declare f text;
begin
  foreach f in array array['public.tv_concierge(text)', 'private.tv_concierge(text)',
    'public.tv_ask(text,text,text)', 'private.tv_ask(text,text,text)'] loop
    if has_function_privilege('authenticated', f, 'execute')
       or has_function_privilege('anon', f, 'execute') then
      raise exception 'FAIL 1: staff or the public can run %', f;
    end if;
    if not has_function_privilege('service_role', f, 'execute') then
      raise exception 'FAIL 1: the Worker cannot run %', f;
    end if;
  end loop;
  if has_table_privilege('authenticated', 'public.concierge_requests', 'insert')
     or has_table_privilege('authenticated', 'public.concierge_requests', 'update')
     or has_table_privilege('authenticated', 'public.concierge_requests', 'delete') then
    raise exception 'FAIL 1: staff can write requests directly';
  end if;
end $$;
\echo 'PASS 1: only the Worker asks for a TV, and staff never write a request'

-- ===== 2. What may not ask ====================================================
set local role service_role;
do $$
begin
  if public.tv_ask(repeat('9', 64), 'towels', null) <> 'unknown' then
    raise exception 'FAIL 2: an unknown TV asked';
  end if;
  if public.tv_ask(repeat('c6', 32), 'towels', null) <> 'no_guest' then
    raise exception 'FAIL 2: an empty room asked';
  end if;
  if public.tv_ask(repeat('c7', 32), 'towels', null) <> 'off' then
    raise exception 'FAIL 2: a restaurant screen asked';
  end if;
  if public.tv_ask(repeat('c5', 32), 'pizza', null) <> 'bad'
     or public.tv_ask(repeat('c5', 32), 'towels', 'lots') <> 'bad'
     or public.tv_ask(repeat('c5', 32), 'wake_up', null) <> 'bad'
     or public.tv_ask(repeat('c5', 32), 'wake_up', '03:00') <> 'bad'
     or public.tv_ask(repeat('c5', 32), 'wake_up', '<b>') <> 'bad'
     or public.tv_ask(repeat('c5', 32), 'taxi', '45') <> 'bad' then
    raise exception 'FAIL 2: a bad kind or choice was taken';
  end if;
end $$;
reset role;
update public.venues set concierge_off = '{laundry}' where id = current_setting('test.c')::uuid;
set local role service_role;
do $$
begin
  if public.tv_ask(repeat('c5', 32), 'laundry', null) <> 'off' then
    raise exception 'FAIL 2: a switched off kind was taken';
  end if;
end $$;
reset role;
do $$
begin
  -- This test's own venues only: testing also holds made up demo requests
  -- (supabase/seed/testing-demo.sql), and this runs with full rights.
  if exists (select 1 from public.concierge_requests
             where venue_id in (current_setting('test.c')::uuid, current_setting('test.d')::uuid)) then
    raise exception 'FAIL 2: a refused ask left a request';
  end if;
end $$;
\echo 'PASS 2: unknown TVs, empty rooms, restaurants, bad and switched off asks are refused'

-- ===== 3. Asking, once per thing, at most 20 an hour ==========================
set local role service_role;
do $$
declare
  shown jsonb;
begin
  if public.tv_ask(repeat('c5', 32), 'towels', null) <> 'ok'
     or public.tv_ask(repeat('c5', 32), 'wake_up', '06:30') <> 'ok' then
    raise exception 'FAIL 3: a good ask was refused';
  end if;
  if public.tv_ask(repeat('c5', 32), 'towels', null) <> 'asked' then
    raise exception 'FAIL 3: the same thing waiting was asked twice';
  end if;
  shown := public.tv_concierge(repeat('c5', 32));
  if shown ->> 'kind' <> 'hotel' or (shown -> 'guest')::boolean is not true
     or jsonb_array_length(shown -> 'asks') <> 2 or shown -> 'off' <> '["laundry"]'::jsonb then
    raise exception 'FAIL 3: the TV was shown %', shown;
  end if;
  if (public.tv_concierge(repeat('c6', 32)) -> 'guest')::boolean is not false
     or public.tv_concierge(repeat('9', 64)) is not null then
    raise exception 'FAIL 3: an empty room or unknown TV was shown requests';
  end if;
end $$;
reset role;
-- 18 more from this stay in the last hour makes 20: the next is refused.
insert into public.concierge_requests (venue_id, room_id, stay_id, kind, done_at)
select venue_id, room_id, id, 'pillows', now() from public.stays, generate_series(1, 18)
where venue_id = current_setting('test.c')::uuid;
set local role service_role;
do $$
begin
  if public.tv_ask(repeat('c5', 32), 'cleaning', null) <> 'busy' then
    raise exception 'FAIL 3: more than 20 an hour were taken';
  end if;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.activity_log where action = 'concierge_asked'
      and venue_id in (current_setting('test.c')::uuid, current_setting('test.d')::uuid)) <> 2 then
    raise exception 'FAIL 3: the asks were not logged exactly once each';
  end if;
end $$;
\echo 'PASS 3: one request per thing waiting, 20 an hour at most, each logged'

-- ===== 4. Done by any member, once; never by another hotel ====================
select set_config('test.q', (select id::text from public.concierge_requests
  where kind = 'towels' and venue_id = current_setting('test.c')::uuid), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
do $$
begin
  if exists (select 1 from public.concierge_requests) then
    raise exception 'FAIL 4: another venue reads hotel C''s requests';
  end if;
  begin
    perform public.concierge_done(current_setting('test.q')::uuid);
    raise exception 'FAIL 4: another venue marked a request';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2"}';
select set_config('test.first', public.concierge_done(current_setting('test.q')::uuid)::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
begin
  if public.concierge_done(current_setting('test.q')::uuid) <> current_setting('test.first')::timestamptz then
    raise exception 'FAIL 4: a second mark changed the time';
  end if;
  begin
    update public.concierge_requests set done_at = null where id = current_setting('test.q')::uuid;
    raise exception 'FAIL 4: the owner wrote to a request directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if (select done_by from public.concierge_requests where id = current_setting('test.q')::uuid)
     is distinct from '00000000-0000-0000-0000-0000000000c2' then
    raise exception 'FAIL 4: the wrong person is recorded';
  end if;
  if (select count(*) from public.activity_log where action = 'concierge_done'
      and venue_id in (current_setting('test.c')::uuid, current_setting('test.d')::uuid)) <> 1 then
    raise exception 'FAIL 4: done was not logged exactly once';
  end if;
end $$;
-- Done, the same thing may be asked again (the 18 made up ones cleared
-- first, as the database's owner: the Worker never touches the table).
delete from public.concierge_requests where kind = 'pillows';
set local role service_role;
do $$
begin
  if public.tv_ask(repeat('c5', 32), 'towels', null) <> 'ok' then
    raise exception 'FAIL 4: towels could not be asked again once done';
  end if;
end $$;
reset role;
\echo 'PASS 4: housekeeping marks it done once, logged; another hotel cannot'

-- ===== 5. The next guest never sees the last one's ============================
update public.stays set checked_out_at = now() where venue_id = current_setting('test.c')::uuid;
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 2 from public.guests g
join public.rooms r on r.venue_id = g.venue_id and r.number = '501'
where g.venue_id = current_setting('test.c')::uuid;
set local role service_role;
do $$
begin
  if jsonb_array_length(public.tv_concierge(repeat('c5', 32)) -> 'asks') <> 0 then
    raise exception 'FAIL 5: the next stay sees the last one''s requests';
  end if;
end $$;
reset role;
\echo 'PASS 5: a new stay starts with no requests'

-- ===== 6. Only the list may be switched off ===================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
begin
  update public.venues set concierge_off = '{taxi, airport}' where id = current_setting('test.c')::uuid;
  begin
    update public.venues set concierge_off = '{spaceship}' where id = current_setting('test.c')::uuid;
    raise exception 'FAIL 6: an unknown kind was switched off';
  exception when check_violation then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2"}';
update public.venues set concierge_off = '{}' where id = current_setting('test.c')::uuid;
reset role;
do $$
begin
  if (select concierge_off from public.venues where id = current_setting('test.c')::uuid) <> '{taxi,airport}' then
    raise exception 'FAIL 6: housekeeping changed what the Concierge offers';
  end if;
end $$;
\echo 'PASS 6: the owner switches items off from the list; housekeeping cannot'

rollback;
