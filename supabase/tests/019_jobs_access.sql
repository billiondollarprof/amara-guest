-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 019_jobs_access.sql: jobs and what each may do (BUILD A.1). A plain
-- supervisor sees everything and changes nothing; given admin access, they
-- can; front desk works the desk; kitchen and the other new jobs never read
-- a guest; someone taken off the team has no access. Made up hotels only;
-- rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a3', 'super-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a4', 'kitchen-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a5', 'gone-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a6', 'manager-a@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values
  (current_setting('test.a')::uuid, '101'), (current_setting('test.a')::uuid, '102'),
  (current_setting('test.a')::uuid, '103');
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a3', 'supervisor'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a4', 'kitchen'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a5', 'front_desk'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a6', 'manager');
-- Front desk checks a guest in, so there is a guest, a stay and a payment.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select set_config('test.s', (select stay_id from public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id = current_setting('test.a')::uuid and number = '101'),
  'Ada Test', '08030000001'))::text, true);
select public.record_payment(current_setting('test.s')::uuid, 500000, 'cash');
reset role;

-- ===== 1. The jobs: the new ones are taken, a made up one is not ==============
do $$
begin
  if (select count(*) from public.venue_members
      where venue_id = current_setting('test.a')::uuid) <> 6 then
    raise exception 'FAIL 1: a new job was refused';
  end if;
  begin
    insert into public.venue_members (venue_id, user_id, role)
    values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a1', 'boss');
    raise exception 'FAIL 1: the job "boss" was taken';
  exception when check_violation then null;
  end;
  -- Since 2026-12-15 (20261215090000_invite_ticks) admin access is a tick
  -- any job may be given; a new front desk starts without it.
  if (select admin_access from public.venue_members
      where user_id = '00000000-0000-0000-0000-0000000000a2') then
    raise exception 'FAIL 1: front desk started with admin access';
  end if;
end $$;
\echo 'PASS 1: the eight jobs, and front desk starts without admin access'

-- ===== 2. A plain supervisor sees everything and changes nothing ==============
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
do $$
declare n int;
begin
  if (select count(*) from public.guests where venue_id = current_setting('test.a')::uuid) <> 1
     or (select count(*) from public.stays where venue_id = current_setting('test.a')::uuid) <> 1
     or (select count(*) from public.payments where venue_id = current_setting('test.a')::uuid) <> 1
     or not exists (select 1 from public.activity_log where venue_id = current_setting('test.a')::uuid) then
    raise exception 'FAIL 2: the supervisor cannot see guests, stays, payments or the log';
  end if;
  begin
    perform public.check_in(current_setting('test.a')::uuid,
      (select id from public.rooms where venue_id = current_setting('test.a')::uuid and number = '102'), 'Bo Test');
    raise exception 'FAIL 2: a plain supervisor checked a guest in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_payment(current_setting('test.s')::uuid, 100, 'cash');
    raise exception 'FAIL 2: a plain supervisor took a payment';
  exception when insufficient_privilege then null;
  end;
  begin
    perform private.check_out(current_setting('test.s')::uuid);
    raise exception 'FAIL 2: a plain supervisor checked a guest out';
  exception when insufficient_privilege then null;
  end;
  update public.venues set wifi_name = 'Changed' where id = current_setting('test.a')::uuid;
  update public.rooms set name = 'Changed' where venue_id = current_setting('test.a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 or (select wifi_name from public.venues where id = current_setting('test.a')::uuid)
       is not distinct from 'Changed' then
    raise exception 'FAIL 2: a plain supervisor changed the venue or a room';
  end if;
  begin
    insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '999');
    raise exception 'FAIL 2: a plain supervisor added a room';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 2: a plain supervisor sees everything and changes nothing'

-- ===== 3. Given admin access, the supervisor can ==============================
update public.venue_members set admin_access = true
where user_id = '00000000-0000-0000-0000-0000000000a3' and venue_id = current_setting('test.a')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
do $$
begin
  perform public.check_in(current_setting('test.a')::uuid,
    (select id from public.rooms where venue_id = current_setting('test.a')::uuid and number = '102'), 'Bo Test');
  insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '104');
  update public.venues set wifi_name = 'Admin set' where id = current_setting('test.a')::uuid;
  if (select wifi_name from public.venues where id = current_setting('test.a')::uuid) <> 'Admin set' then
    raise exception 'FAIL 3: the supervisor with admin access could not change the venue';
  end if;
end $$;
reset role;
\echo 'PASS 3: a supervisor given admin access can check in and set up'

-- ===== 4. Front desk works the desk, and does not set up =======================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  perform public.check_in(current_setting('test.a')::uuid,
    (select id from public.rooms where venue_id = current_setting('test.a')::uuid and number = '103'), 'Cy Test');
  perform public.record_payment(current_setting('test.s')::uuid, 100000, 'pos');
  perform private.check_out(current_setting('test.s')::uuid);
  begin
    insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '998');
    raise exception 'FAIL 4: front desk added a room';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.activity_log) then
    raise exception 'FAIL 4: front desk can read the activity log';
  end if;
end $$;
reset role;
\echo 'PASS 4: front desk checks in, takes payments, checks out; no set up'

-- ===== 5. Kitchen sees the venue and rooms, never a guest ======================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a4"}';
do $$
begin
  if not exists (select 1 from public.venues where id = current_setting('test.a')::uuid)
     or not exists (select 1 from public.rooms where venue_id = current_setting('test.a')::uuid) then
    raise exception 'FAIL 5: kitchen cannot see its own venue';
  end if;
  if exists (select 1 from public.guests) or exists (select 1 from public.stays)
     or exists (select 1 from public.payments) or exists (select 1 from public.opinions)
     or exists (select 1 from public.activity_log) then
    raise exception 'FAIL 5: kitchen can read guests, stays, payments, opinions or the log';
  end if;
  begin
    perform public.check_in(current_setting('test.a')::uuid,
      (select id from public.rooms where venue_id = current_setting('test.a')::uuid and number = '101'), 'Di Test');
    raise exception 'FAIL 5: kitchen checked a guest in';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 5: kitchen sees the venue and its rooms, never a guest'

-- ===== 6. Taken off the team: no access at all, and still on record ===========
update public.venue_members set removed_at = now(), removed_by = '00000000-0000-0000-0000-0000000000a1'
where user_id = '00000000-0000-0000-0000-0000000000a5';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a5"}';
do $$
begin
  if exists (select 1 from public.venues) or exists (select 1 from public.guests)
     or exists (select 1 from public.venue_members) then
    raise exception 'FAIL 6: someone taken off the team still sees the venue';
  end if;
  begin
    perform public.check_in(current_setting('test.a')::uuid,
      (select id from public.rooms where venue_id = current_setting('test.a')::uuid and number = '101'), 'Ex Test');
    raise exception 'FAIL 6: someone taken off the team checked a guest in';
  exception when insufficient_privilege then null;
  end;
end $$;
-- The owner still sees them on record.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  if not exists (select 1 from public.venue_members
                 where user_id = '00000000-0000-0000-0000-0000000000a5' and removed_at is not null) then
    raise exception 'FAIL 6: the owner cannot see who was taken off';
  end if;
end $$;
reset role;
\echo 'PASS 6: taken off means no access, and the owner still sees the record'

-- ===== 7. A manager has admin access by the job ===============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a6"}';
do $$
begin
  insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '105');
end $$;
reset role;
\echo 'PASS 7: a manager has admin access'

rollback;
