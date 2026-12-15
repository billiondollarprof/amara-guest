-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 004_rooms.sql: rooms. Made up people only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role)
values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');

-- ===== 1. The owner adds rooms; they are tidied and logged ===================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
insert into public.rooms (venue_id, number, floor, name)
select current_setting('test.a')::uuid, n::text, '1', null from generate_series(101, 110) n;
insert into public.rooms (venue_id, number, floor, name)
values (current_setting('test.a')::uuid, '  Garden Suite  ', '  ', '  ');
do $$
begin
  if (select count(*) from public.rooms where venue_id in (select id from public.venues where created_at = now())) <> 11 then raise exception 'FAIL 1: 11 rooms expected'; end if;
  if not exists (select 1 from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = 'Garden Suite' and floor is null and name is null) then
    raise exception 'FAIL 1: spaces were not tidied';
  end if;
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'room_added') <> 11 then
    raise exception 'FAIL 1: each new room should be logged';
  end if;
end $$;
reset role;
\echo 'PASS 1: the owner adds rooms, tidied and logged'

-- ===== 2. No two live rooms share a number ===================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, ' 101');
    raise exception 'FAIL 2: a second room 101';
  exception when unique_violation then null; end;
  begin insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, 'garden suite');
    raise exception 'FAIL 2: the same name in other letters';
  exception when unique_violation then null; end;
  begin insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '   ');
    raise exception 'FAIL 2: an empty number';
  exception when check_violation then null; end;
end $$;
-- Another hotel may of course have its own 101 (it already has, in setup below).
reset role;
\echo 'PASS 2: no duplicate or empty room numbers'

-- ===== 3. Archive, then the number is free; nothing is deleted ===============
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
update public.rooms set archived_at = now() where venue_id in (select id from public.venues where created_at = now()) and number = '110';
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '110');
do $$
begin
  if (select count(*) from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '110') <> 2 then
    raise exception 'FAIL 3: archived room should stay, and the number be free';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'room_archived') then
    raise exception 'FAIL 3: archiving was not logged';
  end if;
  begin delete from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '109';
    raise exception 'FAIL 3: a room was deleted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'PASS 3: archived rooms stay, free their number, and nothing is deleted'

-- ===== 4. Front desk sees the rooms but cannot change them ===================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
declare n int;
begin
  if (select count(*) from public.rooms where venue_id in (select id from public.venues where created_at = now())) <> 12 then raise exception 'FAIL 4: desk should see 12 rooms'; end if;
  update public.rooms set name = 'Desk rename' where venue_id in (select id from public.venues where created_at = now()) and number = '101';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 4: front desk renamed a room'; end if;
  begin insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '999');
    raise exception 'FAIL 4: front desk added a room';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'PASS 4: front desk reads rooms, cannot add or change them'

-- ===== 5. Hotel A cannot reach hotel B's rooms ===============================
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '101');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare n int;
begin
  begin insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '202');
    raise exception 'FAIL 5: added a room to hotel B';
  exception when insufficient_privilege then null; end;
  update public.rooms set name = 'Taken' where venue_id = current_setting('test.b')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 5: renamed a hotel B room'; end if;
  begin update public.rooms set venue_id = current_setting('test.b')::uuid where venue_id in (select id from public.venues where created_at = now()) and number = '101';
    raise exception 'FAIL 5: moved a room to hotel B';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'PASS 5: hotel A cannot add to, change or move into hotel B'

-- ===== 6. A cap on rooms per venue ===========================================
insert into public.rooms (venue_id, number)
select current_setting('test.b')::uuid, 'R' || n from generate_series(1, 1999) n;
do $$
begin
  begin insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, 'one too many');
    raise exception 'FAIL 6: the 2,001st room was added';
  exception when program_limit_exceeded then null; end;
end $$;
\echo 'PASS 6: at most 2,000 rooms per venue'

rollback;
