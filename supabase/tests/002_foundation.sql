-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 002_foundation.sql: venues, members and the log behave as planned.
--
-- One check per rule. Each acts as a made up person (or as nobody) and
-- proves the database allows or blocks the right thing. Rolled back at the
-- end. No real people, ever.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara'),
  ('00000000-0000-0000-0000-0000000000c1', 'nobody@test.amara');

-- Owner A creates Hotel A; Owner B creates Hotel B.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('  Hotel A  ', 'hotel', 'Europe/London')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
reset role;

-- The front desk at A is added by the database owner for now (invites come in 2.2).
insert into public.venue_members (venue_id, user_id, role)
values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');

-- ===== 1. Creating a venue makes the creator its owner, and logs it ==========
do $$
declare a uuid := current_setting('test.a')::uuid;
begin
  if (select name from public.venues where id = a) <> 'Hotel A' then
    raise exception 'FAIL 1: the name was not trimmed';
  end if;
  if (select role from public.venue_members
      where venue_id = a and user_id = '00000000-0000-0000-0000-0000000000a1') <> 'owner' then
    raise exception 'FAIL 1: the creator is not the owner';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and venue_id = a and action = 'venue_created') then
    raise exception 'FAIL 1: venue_created was not logged';
  end if;
end $$;
\echo 'PASS 1: create_venue makes an owner and logs it'

-- ===== 2. Somebody not signed in can do nothing ==============================
set local role anon;
do $$
begin
  begin
    perform public.create_venue('Sneaky');
    raise exception 'FAIL 2: anon created a venue';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.venues;
    raise exception 'FAIL 2: anon read venues';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 2: anon can neither create nor read'

-- ===== 3. A signed in stranger sees nothing ==================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
begin
  if (select count(*) from public.venues) <> 0
     or (select count(*) from public.venue_members) <> 0
     or (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now())) <> 0 then
    raise exception 'FAIL 3: a stranger can see venue data';
  end if;
end $$;
reset role;
\echo 'PASS 3: a stranger sees no venue, member or log'

-- ===== 4. Bad input is refused ===============================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
begin
  begin perform public.create_venue('   ');
    raise exception 'FAIL 4: an empty name was accepted';
  exception when check_violation then null; end;
  begin perform public.create_venue('Hotel', 'casino');
    raise exception 'FAIL 4: an unknown kind was accepted';
  exception when check_violation then null; end;
  begin perform public.create_venue('Hotel', 'hotel', 'Mars/Olympus');
    raise exception 'FAIL 4: an unknown timezone was accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.create_venue(repeat('x', 121));
    raise exception 'FAIL 4: a 121 letter name was accepted';
  exception when check_violation then null; end;
end $$;
reset role;
\echo 'PASS 4: empty names, unknown kinds and timezones, long names refused'

-- ===== 5. Nobody writes to the tables directly ===============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare a uuid := current_setting('test.a')::uuid;
begin
  begin insert into public.venues (name) values ('Direct');
    raise exception 'FAIL 5: inserted a venue directly';
  exception when insufficient_privilege then null; end;
  begin insert into public.venue_members (venue_id, user_id, role)
    values (current_setting('test.b')::uuid, '00000000-0000-0000-0000-0000000000a1', 'owner');
    raise exception 'FAIL 5: joined hotel B directly';
  exception when insufficient_privilege then null; end;
  begin update public.venue_members set role = 'owner' where venue_id = a;
    raise exception 'FAIL 5: changed a role directly';
  exception when insufficient_privilege then null; end;
  begin insert into public.activity_log (venue_id, action) values (a, 'forged');
    raise exception 'FAIL 5: wrote the log directly';
  exception when insufficient_privilege then null; end;
  begin update public.venues set created_by = null where id = a;
    raise exception 'FAIL 5: changed created_by';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'PASS 5: no direct inserts, role changes, log writes or created_by changes'

-- ===== 6. Owner A runs Hotel A, and cannot touch Hotel B =====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare n int;
begin
  update public.venues set wifi_name = 'HotelA-Guest', checkout_time = '11:00'
  where id = current_setting('test.a')::uuid;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL 6: the owner could not update their venue'; end if;
  update public.venues set name = 'Taken over' where id = current_setting('test.b')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 6: owner A renamed hotel B'; end if;
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now())) < 1 then
    raise exception 'FAIL 6: the owner cannot read their log';
  end if;
end $$;
reset role;
\echo 'PASS 6: the owner updates their venue and reads its log, and not hotel B'

-- ===== 7. Front desk reads the venue, cannot change it or read the log =======
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
declare n int;
begin
  if (select count(*) from public.venues) <> 1 then
    raise exception 'FAIL 7: front desk should see exactly their venue';
  end if;
  update public.venues set name = 'Desk rename' where id = current_setting('test.a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 7: front desk renamed the venue'; end if;
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now())) <> 0 then
    raise exception 'FAIL 7: front desk can read the log';
  end if;
end $$;
reset role;
\echo 'PASS 7: front desk reads the venue, cannot change it or read the log'

-- ===== 8. The log names the real actor, and only for members =================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select public.log_activity(current_setting('test.a')::uuid, 'room_viewed', 'rooms', '12');
do $$
begin
  begin perform public.log_activity(current_setting('test.b')::uuid, 'forged');
    raise exception 'FAIL 8: logged into hotel B without being a member';
  exception when insufficient_privilege then null; end;
  begin perform public.log_activity(current_setting('test.a')::uuid, 'Guest Name Here');
    raise exception 'FAIL 8: free text got into the action';
  exception when check_violation then null; end;
end $$;
reset role;
do $$
begin
  if (select actor_id from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'room_viewed')
     <> '00000000-0000-0000-0000-0000000000a2' then
    raise exception 'FAIL 8: the log does not name the real actor';
  end if;
end $$;
\echo 'PASS 8: the log names the real actor, refuses outsiders and free text'

-- ===== 9. One person cannot create venues without end =======================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
begin
  for i in 1..20 loop perform public.create_venue('Bulk ' || i); end loop;
  begin perform public.create_venue('Bulk 21');
    raise exception 'FAIL 9: the 21st venue was created';
  exception when program_limit_exceeded then null; end;
end $$;
reset role;
\echo 'PASS 9: the 21st venue for one person is refused'

rollback;
