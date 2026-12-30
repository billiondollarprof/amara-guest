-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 010_admin_access.sql: admin access (owner, manager, supervisor) and meal
-- times (the admin's are the standard; otherwise the time typed at check in
-- reaches that room's TV). Made up hotels only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a3', 'super-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '101');
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '102');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '201');
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a3', 'supervisor');
-- This supervisor has been given admin access (20261215050000_jobs_access).
update public.venue_members set admin_access = true
where user_id = '00000000-0000-0000-0000-0000000000a3' and venue_id = current_setting('test.a')::uuid;

-- ===== 1. A made up role is refused ============================================
do $$
begin
  begin
    insert into public.venue_members (venue_id, user_id, role)
    values (current_setting('test.b')::uuid, '00000000-0000-0000-0000-0000000000a2', 'boss');
    raise exception 'FAIL 1: the role "boss" was taken';
  exception when check_violation then null;
  end;
end $$;
\echo 'PASS 1: only owner, manager, supervisor and front desk are roles'

-- ===== 2. A supervisor has admin access ========================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
update public.venues set lunch_from = '12:00', lunch_to = '15:00'
where id = current_setting('test.a')::uuid;
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '103');
do $$
begin
  if (select lunch_from from public.venues where id = current_setting('test.a')::uuid) is distinct from '12:00'::time then
    raise exception 'FAIL 2: the supervisor could not set lunch';
  end if;
  if not exists (select 1 from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '103') then
    raise exception 'FAIL 2: the supervisor could not add a room';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.a')::uuid) then
    raise exception 'FAIL 2: the supervisor cannot read the activity log';
  end if;
end $$;
-- But not another hotel's.
update public.venues set lunch_from = '01:00' where id = current_setting('test.b')::uuid;
reset role;
do $$
begin
  if (select lunch_from from public.venues where id = current_setting('test.b')::uuid) is not null then
    raise exception 'FAIL 2: hotel A''s supervisor changed hotel B';
  end if;
end $$;
\echo 'PASS 2: a supervisor sets times and adds rooms, only in their own hotel'

-- ===== 3. Front desk cannot change a time the admin set ========================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
update public.venues set lunch_from = '11:00', dinner_from = '18:00'
where id = current_setting('test.a')::uuid;
reset role;
do $$
begin
  if (select lunch_from from public.venues where id = current_setting('test.a')::uuid) is distinct from '12:00'::time
     or (select dinner_from from public.venues where id = current_setting('test.a')::uuid) is not null then
    raise exception 'FAIL 3: front desk changed the venue times';
  end if;
end $$;
\echo 'PASS 3: front desk cannot change the venue''s meal times'

-- ===== 4. Meal times at check in: kept, and junk refused =======================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), 'Ada Test', null,
  '{"breakfast":{"from":"07:00","to":"10:00"},"lunch":{"from":"11:00","to":"14:00"},"dinner":{"from":"19:00","to":"22:30"}}');
do $$
declare bad text;
begin
  foreach bad in array array[
    '[]', '{"supper":{"from":"19:00","to":"22:00"}}', '{"dinner":"19:00"}',
    '{"dinner":{"from":"7pm","to":"22:00"}}', '{"dinner":{"from":"24:00","to":"22:00"}}',
    '{"dinner":{"from":"19:00"}}', '{"dinner":{"from":"19:00","to":"22:00","x":"1"}}',
    '{"dinner":{"from":1900,"to":"22:00"}}'
  ] loop
    begin
      perform public.check_in(current_setting('test.a')::uuid,
        (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102'), 'Bad Times', null, bad::jsonb);
      raise exception 'FAIL 4: % was taken', bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
end $$;
-- The old way, without times, still works.
select public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102'), 'Bo Test');
reset role;
do $$
begin
  if (select meal_times #>> '{dinner,to}' from public.stays s join public.rooms r on r.id = s.room_id
      where r.venue_id in (select id from public.venues where created_at = now()) and r.number = '101') is distinct from '22:30' then
    raise exception 'FAIL 4: the typed times were not kept';
  end if;
  if (select meal_times from public.stays s join public.rooms r on r.id = s.room_id
      where r.venue_id in (select id from public.venues where created_at = now()) and r.number = '102') is distinct from '{}'::jsonb then
    raise exception 'FAIL 4: a check in without times got times';
  end if;
end $$;
\echo 'PASS 4: times typed at check in are kept; junk times are refused'

-- ===== 5. The TV: the admin's time wins, else the room's own ===================
set local role service_role;
select set_config('test.c1', (select code from public.tv_start(repeat('1', 64))), true);
select set_config('test.c2', (select code from public.tv_start(repeat('2', 64))), true);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), current_setting('test.c1'));
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102'), current_setting('test.c2'));
reset role;
set local role service_role;
do $$
declare d jsonb; d2 jsonb;
begin
  d := public.tv_show(repeat('1', 64))->'details';
  if d->>'lunchFrom' is distinct from '12:00' or d->>'lunchTo' is distinct from '15:00' then
    raise exception 'FAIL 5: the admin''s lunch did not win: %', d;
  end if;
  if d->>'breakfastFrom' is distinct from '07:00' or d->>'dinnerTo' is distinct from '22:30' then
    raise exception 'FAIL 5: the room''s own times did not show: %', d;
  end if;
  d2 := public.tv_show(repeat('2', 64))->'details';
  if d2->>'dinnerTo' is not null or d2->>'breakfastFrom' is not null then
    raise exception 'FAIL 5: room 102''s TV saw room 101''s times: %', d2;
  end if;
  if d2->>'lunchFrom' is distinct from '12:00' then
    raise exception 'FAIL 5: room 102 did not get the admin''s lunch';
  end if;
end $$;
reset role;
-- Once the admin sets breakfast and dinner, the admin's times win for all three.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
update public.venues set breakfast_from = '06:00', breakfast_to = '09:00',
  dinner_from = '18:00', dinner_to = '21:00' where id = current_setting('test.a')::uuid;
reset role;
set local role service_role;
do $$
declare d jsonb;
begin
  d := public.tv_show(repeat('1', 64))->'details';
  if d->>'breakfastFrom' is distinct from '06:00' or d->>'breakfastTo' is distinct from '09:00'
     or d->>'lunchFrom' is distinct from '12:00' or d->>'lunchTo' is distinct from '15:00'
     or d->>'dinnerFrom' is distinct from '18:00' or d->>'dinnerTo' is distinct from '21:00' then
    raise exception 'FAIL 5: the admin''s times did not win: %', d;
  end if;
end $$;
reset role;
\echo 'PASS 5: the TV shows the admin''s time, else the time typed for that room'

-- ===== 6. A supervisor pairs a TV; the kitchen cannot =========================
-- (Front desk may, since 20261230090000: 048_pair_tick.sql.)
update public.venue_members set role = 'kitchen'
where venue_id = current_setting('test.a')::uuid and user_id = '00000000-0000-0000-0000-0000000000a2';
set local role service_role;
select set_config('test.c3', (select code from public.tv_start(repeat('3', 64))), true);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  begin
    perform public.pair_tv(current_setting('test.a')::uuid,
      (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '103'), current_setting('test.c3'));
    raise exception 'FAIL 6: the kitchen paired a TV';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 6: the kitchen cannot pair a TV (the supervisor paired two in check 5)'

rollback;
