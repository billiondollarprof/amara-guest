-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 006_tv_pairing.sql: a TV asks for a code, staff type it on a room, the TV
-- then knows its room. Made up TVs only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a3', 'kitchen-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number)
select current_setting('test.a')::uuid, n::text from generate_series(101, 103) n;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '101');
reset role;
insert into public.venue_members (venue_id, user_id, role)
values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk'),
       (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a3', 'kitchen');

create temporary table r as select number, id, venue_id from public.rooms where venue_id in (select id from public.venues where created_at = now());
grant select on r to authenticated;
-- Two made up TV secrets, already hashed (the Worker hashes; we never see a secret).
select set_config('test.tv1', repeat('1', 64), true), set_config('test.tv2', repeat('2', 64), true);

-- ===== 1. Only the Worker can start or ask ===================================
do $$
begin
  if has_function_privilege('authenticated', 'public.tv_start(text)', 'execute')
     or has_function_privilege('anon', 'public.tv_start(text)', 'execute')
     or has_function_privilege('authenticated', 'public.tv_whoami(text)', 'execute')
     or has_function_privilege('authenticated', 'private.tv_whoami(text)', 'execute') then
    raise exception 'FAIL 1: staff or the public can run the TV functions';
  end if;
  if not has_function_privilege('service_role', 'public.tv_start(text)', 'execute') then
    raise exception 'FAIL 1: the Worker cannot start a TV';
  end if;
end $$;
\echo 'PASS 1: only the Worker can run the TV functions'

-- ===== 2. A TV gets a code, the same one again on reload =====================
set local role service_role;
do $$
declare one record; two record; w record;
begin
  select * into one from public.tv_start(current_setting('test.tv1'));
  if one.code !~ '^[A-HJ-NP-Z]{6}$' or one.paired then raise exception 'FAIL 2: bad code %', one.code; end if;
  if one.expires_at < now() + interval '14 minutes' then raise exception 'FAIL 2: code too short lived'; end if;
  select * into two from public.tv_start(current_setting('test.tv1'));
  if two.code <> one.code then raise exception 'FAIL 2: a reload changed the code'; end if;
  select * into w from public.tv_whoami(current_setting('test.tv1'));
  if w.paired or w.code <> one.code then raise exception 'FAIL 2: whoami wrong before pairing'; end if;
  if exists (select 1 from public.tv_whoami(repeat('9', 64))) then
    raise exception 'FAIL 2: an unknown TV got an answer';
  end if;
  begin
    perform public.tv_start('not a hash');
    raise exception 'FAIL 2: a bad token was taken';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('test.code1', one.code, true);
end $$;
reset role;
\echo 'PASS 2: a TV gets a 6 letter code, kept on reload'

-- ===== 3. The kitchen and hotel B cannot pair into hotel A ====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
do $$
begin
  perform public.pair_tv(current_setting('test.a')::uuid,
    (select id from r where number = '101' and venue_id = current_setting('test.a')::uuid),
    current_setting('test.code1'));
  raise exception 'FAIL 3: the kitchen paired a TV';
exception when insufficient_privilege then null;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
do $$
begin
  begin
    perform public.pair_tv(current_setting('test.a')::uuid,
      (select id from r where number = '101' and venue_id = current_setting('test.a')::uuid),
      current_setting('test.code1'));
    raise exception 'FAIL 3: hotel B paired into hotel A';
  exception when insufficient_privilege then null;
  end;
  -- Hotel B's own venue, with hotel A's room: the room is not hotel B's.
  begin
    perform public.pair_tv(current_setting('test.b')::uuid,
      (select id from r where number = '101' and venue_id = current_setting('test.a')::uuid),
      current_setting('test.code1'));
    raise exception 'FAIL 3: hotel B used hotel A''s room';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
do $$
begin
  if exists (select 1 from private.tv_devices where venue_id in (select id from public.venues where created_at = now()) and room_id in
      (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and venue_id in
        (select id from public.venues where created_at = now()))) then
    raise exception 'FAIL 3: a refused pairing left a TV paired';
  end if;
end $$;
\echo 'PASS 3: the kitchen and other hotels cannot pair'

-- ===== 4. The owner pairs, typed loosely; the TV knows its room ==============
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare loose text := lower(substr(current_setting('test.code1'), 1, 3)) || ' - '
                      || substr(current_setting('test.code1'), 4);
begin
  if public.pair_tv(current_setting('test.a')::uuid,
       (select id from r where number = '101' and venue_id = current_setting('test.a')::uuid),
       loose) <> 'ok' then
    raise exception 'FAIL 4: pairing refused';
  end if;
  if (select count(*) from public.room_tvs(current_setting('test.a')::uuid)) <> 1 then
    raise exception 'FAIL 4: room_tvs does not show the TV';
  end if;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
do $$
begin
  if exists (select 1 from public.room_tvs(current_setting('test.a')::uuid)) then
    raise exception 'FAIL 4: hotel B sees hotel A''s TVs';
  end if;
end $$;
reset role;
set local role service_role;
do $$
declare w record; s record;
begin
  select * into w from public.tv_whoami(current_setting('test.tv1'));
  if not w.paired or w.room_number <> '101' or w.venue_name <> 'Hotel A' or w.code is not null then
    raise exception 'FAIL 4: the TV does not know its room';
  end if;
  select * into s from public.tv_start(current_setting('test.tv1'));
  if not s.paired or s.code is not null then raise exception 'FAIL 4: a paired TV got a code'; end if;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'tv_paired') then
    raise exception 'FAIL 4: pairing not logged';
  end if;
  if (select last_seen_at from private.tv_devices where venue_id in (select id from public.venues where created_at = now()) and token_hash = current_setting('test.tv1')) is null then
    raise exception 'FAIL 4: last seen not kept';
  end if;
end $$;
\echo 'PASS 4: the owner pairs a TV; it knows its room; logged'

-- ===== 5. Guessing codes stops after 10 wrong tries ==========================
set local role service_role;
select set_config('test.code2', (select code from public.tv_start(current_setting('test.tv2'))), true);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare room uuid := (select id from r where number = '102' and venue_id = current_setting('test.a')::uuid);
begin
  for i in 1..10 loop
    if public.pair_tv(current_setting('test.a')::uuid, room, 'ZZZZZZ') <> 'wrong_code' then
      raise exception 'FAIL 5: a wrong code was not refused';
    end if;
  end loop;
  if public.pair_tv(current_setting('test.a')::uuid, room, current_setting('test.code2')) <> 'too_many_tries' then
    raise exception 'FAIL 5: the 11th try was allowed';
  end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from private.tv_devices where venue_id in (select id from public.venues where created_at = now()) and token_hash = current_setting('test.tv2') and room_id is not null) then
    raise exception 'FAIL 5: a locked out person paired anyway';
  end if;
  -- The wait ends after 15 minutes.
  update private.tv_pair_tries set window_start = now() - interval '16 minutes';
end $$;
\echo 'PASS 5: 10 wrong codes, then a wait'

-- ===== 6. An expired code is refused =========================================
update private.tv_devices set code_expires_at = now() - interval '1 second'
where token_hash = current_setting('test.tv2');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  if public.pair_tv(current_setting('test.a')::uuid,
       (select id from r where number = '102' and venue_id = current_setting('test.a')::uuid),
       current_setting('test.code2')) <> 'wrong_code' then
    raise exception 'FAIL 6: an expired code paired';
  end if;
end $$;
reset role;
\echo 'PASS 6: an expired code is refused'

-- ===== 7. A page from before: the new TV takes the old one's place ===========
set local role service_role;
select set_config('test.code2', (select code from public.tv_start(current_setting('test.tv2'))), true);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from r where number = '101' and venue_id = current_setting('test.a')::uuid),
  current_setting('test.code2'));
reset role;
set local role service_role;
do $$
declare w1 record; w2 record; s record;
begin
  select * into w1 from public.tv_whoami(current_setting('test.tv1'));
  select * into w2 from public.tv_whoami(current_setting('test.tv2'));
  if w1.paired or not w2.paired or w2.room_number <> '101' then
    raise exception 'FAIL 7: two TVs in one room, or the new one is not there';
  end if;
  select * into s from public.tv_start(current_setting('test.tv1'));
  if s.paired or s.code is null then raise exception 'FAIL 7: the freed TV got no new code'; end if;
end $$;
reset role;
\echo 'PASS 7: one TV per room; the old one asks for a new code'

-- ===== 8. Unpair: owner yes, front desk no; archiving frees the TV ===========
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  perform public.unpair_tv((select id from r where number = '101' and venue_id = current_setting('test.a')::uuid));
  raise exception 'FAIL 8: front desk unpaired a TV';
exception when insufficient_privilege then null;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.unpair_tv((select id from r where number = '101' and venue_id = current_setting('test.a')::uuid));
do $$
begin
  if exists (select 1 from public.room_tvs(current_setting('test.a')::uuid)) then
    raise exception 'FAIL 8: unpair left the TV';
  end if;
end $$;
reset role;
set local role service_role;
select set_config('test.code1', (select code from public.tv_start(current_setting('test.tv1'))), true);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from r where number = '103' and venue_id = current_setting('test.a')::uuid),
  current_setting('test.code1'));
update public.rooms set archived_at = now()
where id = (select id from r where venue_id in (select id from public.venues where created_at = now()) and number = '103' and venue_id = current_setting('test.a')::uuid);
reset role;
do $$
begin
  if exists (select 1 from private.tv_devices where venue_id in (select id from public.venues where created_at = now()) and room_id is not null and token_hash = current_setting('test.tv1')) then
    raise exception 'FAIL 8: an archived room kept its TV';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'tv_unpaired') then
    raise exception 'FAIL 8: unpairing not logged';
  end if;
end $$;
\echo 'PASS 8: owner unpairs, front desk cannot; archiving frees the TV'

-- ===== 9. Codes use only the 24 clear letters ================================
do $$
declare c text;
begin
  for i in 1..300 loop
    c := private.new_pair_code();
    if c !~ '^[A-HJ-NP-Z]{6}$' then raise exception 'FAIL 9: bad code %', c; end if;
  end loop;
end $$;
\echo 'PASS 9: codes are 6 clear letters, never I or O'

rollback;
