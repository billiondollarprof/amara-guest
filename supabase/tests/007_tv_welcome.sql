-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 007_tv_welcome.sql: a paired TV learns the welcome due in its room, shows
-- it once, and never sees another room's guest. Made up guests only;
-- rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number)
select current_setting('test.a')::uuid, n::text from generate_series(101, 102) n;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '101');
reset role;

create temporary table r as select number, id, venue_id from public.rooms where venue_id in (select id from public.venues where created_at = now());
grant select on r to authenticated;
select set_config('test.r101', (select id::text from r where number = '101' and venue_id = current_setting('test.a')::uuid), true),
       set_config('test.r102', (select id::text from r where number = '102' and venue_id = current_setting('test.a')::uuid), true),
       set_config('test.rb', (select id::text from r where venue_id = current_setting('test.b')::uuid), true);
-- Made up TV secrets, already hashed: tv1 in hotel A room 101, tv2 in hotel
-- B room 101, tv3 never paired.
select set_config('test.tv1', repeat('1', 64), true), set_config('test.tv2', repeat('2', 64), true),
       set_config('test.tv3', repeat('3', 64), true);

-- Pair tv1 and tv2 the way staff do.
set local role service_role;
select set_config('test.c1', (select code from public.tv_start(current_setting('test.tv1'))), true);
select set_config('test.c2', (select code from public.tv_start(current_setting('test.tv2'))), true);
select public.tv_start(current_setting('test.tv3'));
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.pair_tv(current_setting('test.a')::uuid, current_setting('test.r101')::uuid, current_setting('test.c1'));
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.pair_tv(current_setting('test.b')::uuid, current_setting('test.rb')::uuid, current_setting('test.c2'));
reset role;

-- ===== 1. Only the Worker can ask =============================================
do $$
begin
  if has_function_privilege('authenticated', 'public.tv_now(text)', 'execute')
     or has_function_privilege('anon', 'public.tv_now(text)', 'execute')
     or has_function_privilege('authenticated', 'private.tv_now(text)', 'execute')
     or has_function_privilege('authenticated', 'public.tv_welcome_seen(text, uuid)', 'execute')
     or has_function_privilege('anon', 'public.tv_welcome_seen(text, uuid)', 'execute') then
    raise exception 'FAIL 1: staff or the public can run the welcome functions';
  end if;
  if not has_function_privilege('service_role', 'public.tv_now(text)', 'execute')
     or not has_function_privilege('service_role', 'public.tv_welcome_seen(text, uuid)', 'execute') then
    raise exception 'FAIL 1: the Worker cannot ask';
  end if;
end $$;
\echo 'PASS 1: only the Worker can run the welcome functions'

-- ===== 2. An empty room: paired, nothing due ==================================
set local role service_role;
do $$
declare n record;
begin
  select * into n from public.tv_now(current_setting('test.tv1'));
  if not n.paired or n.room_number <> '101' or n.welcome_stay_id is not null then
    raise exception 'FAIL 2: an empty room % % %', n.paired, n.room_number, n.welcome_stay_id;
  end if;
  select * into n from public.tv_now(current_setting('test.tv3'));
  if n.paired or n.welcome_stay_id is not null or n.code is null then
    raise exception 'FAIL 2: an unpaired TV did not get its code';
  end if;
  if exists (select 1 from public.tv_now(repeat('9', 64))) then
    raise exception 'FAIL 2: an unknown TV got an answer';
  end if;
end $$;
reset role;
\echo 'PASS 2: an empty room has nothing due, an unpaired TV gets its code'

-- ===== 3. A check in: the welcome is due, with the name and visit ============
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.stay', (select stay_id::text from public.check_in(current_setting('test.a')::uuid,
  current_setting('test.r101')::uuid, 'Obi Test', '+2348031234567')), true);
reset role;
set local role service_role;
do $$
declare n record;
begin
  select * into n from public.tv_now(current_setting('test.tv1'));
  if n.welcome_stay_id is distinct from current_setting('test.stay')::uuid
     or n.welcome_name <> 'Obi Test' or n.welcome_visit <> 1 then
    raise exception 'FAIL 3: welcome not due: % % %', n.welcome_stay_id, n.welcome_name, n.welcome_visit;
  end if;
  -- Hotel B's TV sees nothing of hotel A's guest.
  select * into n from public.tv_now(current_setting('test.tv2'));
  if n.welcome_stay_id is not null or n.welcome_name is not null then
    raise exception 'FAIL 3: hotel B''s TV saw hotel A''s guest';
  end if;
end $$;
reset role;
\echo 'PASS 3: the room''s TV gets the guest''s welcome, another hotel''s TV does not'

-- ===== 4. Another TV cannot mark it; the room's TV marks it once ==============
set local role service_role;
do $$
declare n record;
begin
  if public.tv_welcome_seen(current_setting('test.tv2'), current_setting('test.stay')::uuid) then
    raise exception 'FAIL 4: hotel B''s TV marked hotel A''s welcome';
  end if;
  if public.tv_welcome_seen(current_setting('test.tv3'), current_setting('test.stay')::uuid)
     or public.tv_welcome_seen(repeat('9', 64), current_setting('test.stay')::uuid) then
    raise exception 'FAIL 4: an unpaired or unknown TV marked a welcome';
  end if;
  if not public.tv_welcome_seen(current_setting('test.tv1'), current_setting('test.stay')::uuid) then
    raise exception 'FAIL 4: the room''s TV could not mark its welcome';
  end if;
  if public.tv_welcome_seen(current_setting('test.tv1'), current_setting('test.stay')::uuid) then
    raise exception 'FAIL 4: marked twice';
  end if;
  select * into n from public.tv_now(current_setting('test.tv1'));
  if n.welcome_stay_id is not null or n.welcome_name is not null then
    raise exception 'FAIL 4: the name still reached the TV after the welcome';
  end if;
end $$;
reset role;
\echo 'PASS 4: only the room''s TV marks the welcome, once, and the name then stops'

-- ===== 5. Checkout clears it; a second visit is due again =====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select private.check_out(current_setting('test.stay')::uuid);
reset role;
-- The double tap guard counts from the last stay; move it back as if a day passed.
update public.guests set last_stay_at = now() - interval '1 day' where name = 'Obi Test';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.stay2', (select stay_id::text from public.check_in(current_setting('test.a')::uuid,
  current_setting('test.r101')::uuid, 'Obi Test', '08031234567')), true);
reset role;
set local role service_role;
do $$
declare n record;
begin
  if public.tv_welcome_seen(current_setting('test.tv1'), current_setting('test.stay')::uuid) then
    raise exception 'FAIL 5: a checked out stay was marked';
  end if;
  select * into n from public.tv_now(current_setting('test.tv1'));
  if n.welcome_stay_id is distinct from current_setting('test.stay2')::uuid or n.welcome_visit <> 2 then
    raise exception 'FAIL 5: the second visit is not due: % %', n.welcome_stay_id, n.welcome_visit;
  end if;
end $$;
reset role;
\echo 'PASS 5: checkout ends it, the next visit is due with visit 2'

-- ===== 6. Room 101's TV cannot mark room 102's stay ===========================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.stay102', (select stay_id::text from public.check_in(current_setting('test.a')::uuid,
  current_setting('test.r102')::uuid, 'Ada Test', null)), true);
reset role;
set local role service_role;
do $$
begin
  if public.tv_welcome_seen(current_setting('test.tv1'), current_setting('test.stay102')::uuid) then
    raise exception 'FAIL 6: room 101''s TV marked room 102''s welcome';
  end if;
end $$;
reset role;
do $$
begin
  if (select welcome_shown_at from public.stays where venue_id in (select id from public.venues where created_at = now()) and id = current_setting('test.stay102')::uuid) is not null then
    raise exception 'FAIL 6: room 102''s welcome was marked';
  end if;
end $$;
\echo 'PASS 6: a TV cannot mark another room''s welcome'

-- ===== 7. A TV left off all stay: after checkout nothing is due ==============
-- The second visit's welcome was never shown. Once they check out, the TV
-- must not greet them, and cannot mark it.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select private.check_out(current_setting('test.stay2')::uuid);
reset role;
set local role service_role;
do $$
declare n record;
begin
  select * into n from public.tv_now(current_setting('test.tv1'));
  if n.welcome_stay_id is not null or n.welcome_name is not null then
    raise exception 'FAIL 7: a checked out guest is still due a welcome';
  end if;
  if public.tv_welcome_seen(current_setting('test.tv1'), current_setting('test.stay2')::uuid) then
    raise exception 'FAIL 7: a checked out stay was marked';
  end if;
end $$;
reset role;
\echo 'PASS 7: a guest who checked out before their TV woke is not greeted'

rollback;
