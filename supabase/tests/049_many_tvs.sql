-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 049_many_tvs.sql: more than one TV in a room. Made up people, guests and TVs
-- only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000049' || n)::uuid, 't' || n || '@test.amara'
from unnest(array['a1','a2','a3','b1']) n;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000049a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number)
select current_setting('test.a')::uuid, n from unnest(array['101', '102']) n;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000049b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '101');
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000049a2', 'front_desk'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000049a3', 'kitchen');
select set_config('test.r1', (select id::text from public.rooms where venue_id = current_setting('test.a')::uuid and number = '101'), true),
       set_config('test.r2', (select id::text from public.rooms where venue_id = current_setting('test.a')::uuid and number = '102'), true),
       set_config('test.rb', (select id::text from public.rooms where venue_id = current_setting('test.b')::uuid), true);

-- TV number n: its hash, its code now, its id, and becoming somebody.
create function pg_temp.hash(n int) returns text language sql as $$ select repeat(lpad(n::text, 4, '4'), 16) $$;
create function pg_temp.code(n int) returns text language sql as $$ select code from private.tv_start(pg_temp.hash(n)) $$;
create function pg_temp.tv(n int) returns private.tv_devices language sql as $$
  select t from private.tv_devices t where token_hash = pg_temp.hash(n) $$;
create function pg_temp.be(who text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000049' || who)::text, true) $$;
create function pg_temp.pair(n int, room text, name text default null, replaces int default null)
returns text language plpgsql as $$
declare c text := pg_temp.code(n); old uuid := case when replaces is not null then (pg_temp.tv(replaces)).id end;
begin
  return public.tv_pair_room(current_setting('test.a')::uuid, current_setting('test.' || room)::uuid, c, name, old);
end $$;

-- ===== 1. Two TVs in one room, named ==========================================
do $$
begin
  perform pg_temp.be('a2');
  if pg_temp.pair(1, 'r1', '  Sitting   room ') <> 'ok' or pg_temp.pair(2, 'r1', 'Bedroom') <> 'ok' then
    raise exception 'FAIL 1: front desk could not pair two TVs';
  end if;
  if (select array_agg(name order by name) from public.room_tvs(current_setting('test.a')::uuid)
      where room_id = current_setting('test.r1')::uuid and tv_id is not null)
     is distinct from array['Bedroom', 'Sitting room'] then
    raise exception 'FAIL 1: the room does not show both, by name';
  end if;
  begin
    perform pg_temp.pair(3, 'r1', repeat('x', 31));
    raise exception 'FAIL 1: a name of 31 letters was taken';
  exception when check_violation then null;
  end;
end $$;
\echo 'PASS 1: front desk pairs two TVs to one room, each with a name'

-- ===== 2. One takes the place of another, and no other is touched ============
do $$
begin
  if pg_temp.pair(3, 'r1', null, 2) <> 'ok' then raise exception 'FAIL 2: not replaced'; end if;
  if (pg_temp.tv(2)).room_id is not null or (pg_temp.tv(2)).name is not null then
    raise exception 'FAIL 2: the old TV was not freed';
  end if;
  if (pg_temp.tv(3)).name is distinct from 'Bedroom' or (pg_temp.tv(1)).room_id is null then
    raise exception 'FAIL 2: the name was not kept, or the wrong TV went';
  end if;
  -- One to replace that is not in this room: nothing happens, no code is used.
  if pg_temp.pair(4, 'r2') <> 'ok' or pg_temp.pair(5, 'r1', null, 4) <> 'tv_gone' then
    raise exception 'FAIL 2: a TV of another room was replaced';
  end if;
  if (pg_temp.tv(4)).room_id is null or (pg_temp.tv(5)).pair_code is null then
    raise exception 'FAIL 2: a refused swap changed something';
  end if;
  if (select count(*) from public.activity_log where venue_id = current_setting('test.a')::uuid
      and action = 'tv_replaced') <> 1 then
    raise exception 'FAIL 2: the swap is not in the log';
  end if;
end $$;
\echo 'PASS 2: a swap frees only the TV it names, and keeps its name'

-- ===== 3. At most 6 to a room =================================================
do $$
declare n int;
begin
  for n in 11..14 loop
    if pg_temp.pair(n, 'r1') <> 'ok' then raise exception 'FAIL 3: TV % refused', n; end if;
  end loop;
  if pg_temp.pair(15, 'r1') <> 'room_full' then raise exception 'FAIL 3: a 7th TV was taken'; end if;
  if pg_temp.pair(15, 'r1', null, 14) <> 'ok' then raise exception 'FAIL 3: a full room takes no swap'; end if;
end $$;
\echo 'PASS 3: 6 TVs to a room at most, and a swap still works'

-- ===== 4. Who may: name one, take one off, and never another hotel's ========
do $$
declare
  who text;
  target uuid := (pg_temp.tv(1)).id;
begin
  perform pg_temp.be('a2');
  perform public.tv_rename(target, 'Study');
  if (pg_temp.tv(1)).name is distinct from 'Study' then raise exception 'FAIL 4: not named'; end if;
  foreach who in array array['a3', 'b1'] loop
    perform pg_temp.be(who);
    begin
      perform public.tv_rename(target, 'Mine');
      raise exception 'FAIL 4: % named hotel A''s TV', who;
    exception when insufficient_privilege then null;
    end;
  end loop;
  foreach who in array array['a2', 'a3', 'b1'] loop
    perform pg_temp.be(who);
    begin
      perform public.tv_unpair(target);
      raise exception 'FAIL 4: % unpaired hotel A''s TV', who;
    exception when insufficient_privilege then null;
    end;
  end loop;
  -- Hotel B: into its own room, in the place of hotel A's TV.
  perform pg_temp.be('b1');
  if public.tv_pair_room(current_setting('test.b')::uuid, current_setting('test.rb')::uuid,
                         pg_temp.code(20), null, target) <> 'tv_gone' then
    raise exception 'FAIL 4: hotel B swapped out hotel A''s TV';
  end if;
  begin
    perform public.tv_pair_room(current_setting('test.a')::uuid, current_setting('test.r1')::uuid,
                                pg_temp.code(20), null, target);
    raise exception 'FAIL 4: hotel B paired into hotel A';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.room_tvs(current_setting('test.a')::uuid)) then
    raise exception 'FAIL 4: hotel B sees hotel A''s TVs';
  end if;
  perform pg_temp.be('a3');
  begin
    perform pg_temp.pair(20, 'r2');
    raise exception 'FAIL 4: the kitchen paired a TV';
  exception when insufficient_privilege then null;
  end;
  if (pg_temp.tv(1)).room_id is null or (pg_temp.tv(1)).name is distinct from 'Study' then
    raise exception 'FAIL 4: a refused call changed the TV';
  end if;
  if has_function_privilege('anon', 'public.tv_pair_room(uuid, uuid, text, text, uuid)', 'execute')
     or has_function_privilege('anon', 'public.tv_unpair(uuid)', 'execute')
     or has_function_privilege('anon', 'public.tv_rename(uuid, text)', 'execute')
     or has_function_privilege('authenticated', 'private.free_tv(uuid)', 'execute') then
    raise exception 'FAIL 4: a door stands open';
  end if;
end $$;
\echo 'PASS 4: naming needs the tick, taking off needs admin, and no hotel reaches another''s TV'

-- ===== 5. A page from before never guesses ====================================
do $$
begin
  perform pg_temp.be('a1');
  begin
    perform public.unpair_tv(current_setting('test.r1')::uuid);
    raise exception 'FAIL 5: the old Unpair took one of six';
  exception when invalid_parameter_value then null;
  end;
  perform public.tv_unpair((pg_temp.tv(n)).id) from unnest(array[11, 12, 13, 15]) n;
  if (select count(*) from public.room_tvs(current_setting('test.a')::uuid)
      where room_id = current_setting('test.r1')::uuid) <> 2 then
    raise exception 'FAIL 5: unpairing four did not leave two';
  end if;
  if public.pair_tv(current_setting('test.a')::uuid, current_setting('test.r1')::uuid,
                    pg_temp.code(11)) <> 'ok'
     or (pg_temp.tv(1)).room_id is null or (pg_temp.tv(3)).room_id is null then
    raise exception 'FAIL 5: the old Pair took a TV off a room with two';
  end if;
  if public.pair_tv(current_setting('test.a')::uuid, current_setting('test.r2')::uuid,
                    pg_temp.code(12)) <> 'ok'
     or (pg_temp.tv(4)).room_id is not null then
    raise exception 'FAIL 5: the old Pair did not swap the only TV';
  end if;
  perform public.unpair_tv(current_setting('test.r2')::uuid);
  if (pg_temp.tv(12)).room_id is not null then raise exception 'FAIL 5: the old Unpair failed'; end if;
  perform public.tv_unpair((pg_temp.tv(11)).id);
end $$;
\echo 'PASS 5: a page from before swaps or unpairs the only TV, and never guesses among more'

-- ===== 6. Each TV welcomes the guest, once ===================================
-- The guest comes an hour after the two TVs (1 and 3) were paired.
update private.tv_devices set paired_at = now() - interval '1 hour'
where room_id = current_setting('test.r1')::uuid;
select pg_temp.be('a2');
set local role authenticated;
select set_config('test.stay', (select stay_id::text from public.check_in(
  current_setting('test.a')::uuid, current_setting('test.r1')::uuid, 'Obi Test', '+2348031234567')), true);
reset role;
create function pg_temp.due(n int) returns text language sql as $$
  select welcome_name from private.tv_now(pg_temp.hash(n)) $$;
do $$
declare stay uuid := current_setting('test.stay')::uuid;
begin
  if pg_temp.due(1) is distinct from 'Obi Test' or pg_temp.due(3) is distinct from 'Obi Test' then
    raise exception 'FAIL 6: not both TVs welcome the guest';
  end if;
  if not public.tv_welcome_seen(pg_temp.hash(1), stay) or public.tv_welcome_seen(pg_temp.hash(1), stay) then
    raise exception 'FAIL 6: the first TV did not mark it once';
  end if;
  if pg_temp.due(1) is not null then raise exception 'FAIL 6: the first TV welcomes twice'; end if;
  if pg_temp.due(3) is distinct from 'Obi Test' then
    raise exception 'FAIL 6: the first TV silenced the second';
  end if;
  if not public.tv_welcome_seen(pg_temp.hash(3), stay) or pg_temp.due(3) is not null then
    raise exception 'FAIL 6: the second TV did not finish';
  end if;
  -- A TV put in during the stay does not welcome somebody already welcomed.
  update public.stays set checked_in_at = now() - interval '30 minutes' where id = stay;
  perform pg_temp.be('a1');
  if pg_temp.pair(11, 'r1') <> 'ok' or pg_temp.due(11) is not null then
    raise exception 'FAIL 6: a new TV welcomed a guest from before';
  end if;
  -- And a TV of another room cannot mark this one.
  if pg_temp.pair(12, 'r2') <> 'ok' or public.tv_welcome_seen(pg_temp.hash(12), stay) then
    raise exception 'FAIL 6: another room''s TV marked the welcome';
  end if;
end $$;
\echo 'PASS 6: every TV in the room welcomes the guest once'

-- ===== 7. Both show the same guest, and archiving frees every TV ============
do $$
begin
  if (public.tv_show(pg_temp.hash(1)) - 'now') is distinct from (public.tv_show(pg_temp.hash(3)) - 'now') then
    raise exception 'FAIL 7: two TVs of one room show different things';
  end if;
end $$;
update public.stays set checked_out_at = now() where id = current_setting('test.stay')::uuid;
update public.rooms set archived_at = now() where id = current_setting('test.r1')::uuid;
do $$
begin
  if exists (select 1 from private.tv_devices where room_id = current_setting('test.r1')::uuid)
     or (pg_temp.tv(3)).name is not null then
    raise exception 'FAIL 7: an archived room kept a TV';
  end if;
  if (pg_temp.tv(12)).room_id is null then raise exception 'FAIL 7: another room lost its TV'; end if;
end $$;
\echo 'PASS 7: the same guest on every TV, and an archived room frees them all'

rollback;
