-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 050_areas.sql: TVs in a hotel's areas. Made up people, guests and TVs only;
-- rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000050' || n)::uuid, 'a50' || n || '@test.amara'
from unnest(array['a1','a2','a3','b1']) n;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000050a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '101');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000050b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000050a2', 'front_desk'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000050a3', 'kitchen');
create function pg_temp.be(who text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000050' || who)::text, true) $$;
create function pg_temp.a() returns uuid language sql as $$ select current_setting('test.a')::uuid $$;
-- Runs it, and says how it was refused.
create function pg_temp.no(q text) returns text language plpgsql as $$
begin execute q; return 'allowed'; exception when others then return sqlstate || ' ' || sqlerrm; end $$;

-- ===== 1. The usual areas are there for whoever pairs, once ====================
do $$
declare one uuid; two uuid;
begin
  perform pg_temp.be('a2');
  one := public.tv_area(pg_temp.a(), 'restaurant'); two := public.tv_area(pg_temp.a(), 'restaurant');
  if one is null or one <> two then raise exception 'FAIL 1: two Restaurants were made'; end if;
  if (select number || '/' || area from public.rooms where id = one) <> 'Restaurant/restaurant' then
    raise exception 'FAIL 1: the Restaurant is not one'; end if;
  perform set_config('test.r', one::text, true);
  if pg_temp.no('select public.tv_area(pg_temp.a(), ''bar'', ''Pool bar'')') not like '42501%' then
    raise exception 'FAIL 1: front desk named a new area'; end if;
  perform pg_temp.be('a3');
  if pg_temp.no('select public.tv_area(pg_temp.a(), ''gym'')') not like '42501%' then
    raise exception 'FAIL 1: kitchen made an area'; end if;
  perform pg_temp.be('b1');
  if pg_temp.no('select public.tv_area(pg_temp.a(), ''gym'')') not like '42501%' then
    raise exception 'FAIL 1: another hotel made an area here'; end if;
  perform pg_temp.be('a1');
  perform public.tv_area(pg_temp.a(), 'bar', '  Pool   bar ');
  if not exists (select 1 from public.rooms where venue_id = pg_temp.a() and number = 'Pool bar' and area = 'bar') then
    raise exception 'FAIL 1: admin could not name an area'; end if;
  if pg_temp.no('select public.tv_area(pg_temp.a(), ''gym'', ''pool BAR'')') not like '23505%'
     or pg_temp.no('select public.tv_area(pg_temp.a(), ''gym'', ''101'')') not like '23505%' then
    raise exception 'FAIL 1: a name in use was taken again'; end if;
  if pg_temp.no('select public.tv_area(pg_temp.a(), ''other'')') not like '22023%'
     or pg_temp.no('select public.tv_area(pg_temp.a(), ''spa'', ''Spa'')') not like '22023%' then
    raise exception 'FAIL 1: an area that is not one was made'; end if;
end $$;
\echo 'PASS 1: usual areas for whoever pairs, own names for admins, no doubles'

-- ===== 2. A restaurant venue has no areas, and 40 is the most ==================
do $$
begin
  update public.venues set kind = 'restaurant' where id = current_setting('test.b')::uuid;
  perform pg_temp.be('b1');
  if pg_temp.no('select public.tv_area(current_setting(''test.b'')::uuid, ''gym'')') not like '22023%' then
    raise exception 'FAIL 2: a restaurant made an area'; end if;
  perform pg_temp.be('a1');
  perform public.tv_area(pg_temp.a(), 'other', 'Hall ' || n) from generate_series(1, 38) n;
  if pg_temp.no('select public.tv_area(pg_temp.a(), ''gym'')') not like '23514%' then
    raise exception 'FAIL 2: a 41st area was made'; end if;
  update public.rooms set archived_at = now() where venue_id = pg_temp.a() and number like 'Hall %';
end $$;
\echo 'PASS 2: hotels only, and 40 at the most'

-- ===== 3. Nobody writes the column by hand ====================================
set local role authenticated;
do $$
begin
  if pg_temp.no('insert into public.rooms (venue_id, number, area) values (pg_temp.a(), ''X'', ''gym'')') not like '42501%'
     or pg_temp.no('update public.rooms set area = null where venue_id = pg_temp.a()') not like '42501%' then
    raise exception 'FAIL 3: an area was written by hand'; end if;
end $$;
\echo 'PASS 3: a room cannot be turned into an area, or back'

-- ===== 4. No guest is ever put in one =========================================
do $$
begin
  perform pg_temp.be('a2');
  if pg_temp.no('select public.check_in(pg_temp.a(), current_setting(''test.r'')::uuid, ''Made Up'')') not like '22023%' then
    raise exception 'FAIL 4: a guest was checked in to the Restaurant'; end if;
  if (select count(*) from public.rooms_free(pg_temp.a(), current_date, current_date + 1)) <> 1 then
    raise exception 'FAIL 4: an area is offered as a free room'; end if;
end $$;
reset role;
do $$
begin
  if pg_temp.no('insert into public.bookings (venue_id, room_id, guest_name, arrives_on, leaves_on)
      values (pg_temp.a(), current_setting(''test.r'')::uuid, ''Made Up'', current_date, current_date + 1)')
     not like '%not available%' then
    raise exception 'FAIL 4: the Restaurant was booked'; end if;
end $$;
\echo 'PASS 4: no check in, no booking, never a free room'

-- ===== 5. Its TV pairs, and carries its own opinion code =======================
do $$
declare c text; s jsonb; code text; h text := repeat('5050', 16);
begin
  perform pg_temp.be('a2');
  c := (select t.code from private.tv_start(h) t);
  if public.tv_pair_room(pg_temp.a(), current_setting('test.r')::uuid, c) <> 'ok' then
    raise exception 'FAIL 5: the TV did not pair'; end if;
  s := private.tv_show(h);
  if s ->> 'area' <> 'restaurant' or (s ->> 'opinionsDue')::boolean then
    raise exception 'FAIL 5: the TV does not know its area: %', s; end if;
  code := s ->> 'opinionsCode';
  if code is distinct from (select opinion_code from public.rooms where id = current_setting('test.r')::uuid) then
    raise exception 'FAIL 5: the wrong code'; end if;
  if private.opinion_where(code) ->> 'kind' is distinct from 'restaurant' then
    raise exception 'FAIL 5: the code leads nowhere'; end if;
  if private.opinion_drop(code, 5, null) <> 'ok' or private.opinion_drop(code, 2, 'Cold') <> 'ok' then
    raise exception 'FAIL 5: an opinion was not taken'; end if;
  -- A room's own code still opens nothing.
  if private.opinion_where((select opinion_code from public.rooms where venue_id = pg_temp.a() and number = '101')) is not null then
    raise exception 'FAIL 5: a hotel room''s code opened'; end if;
  if private.tv_ask(h, 'towels', null) = 'ok' then raise exception 'FAIL 5: an area asked for towels'; end if;
end $$;
do $$
begin
  perform pg_temp.be('a2');
  insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
  select md5('m' || n) || md5('n' || n), pg_temp.a(), current_setting('test.r')::uuid, now() from generate_series(1, 18) n;
  if public.tv_pair_room(pg_temp.a(), current_setting('test.r')::uuid, (select t.code from private.tv_start(repeat('5051', 16)) t)) <> 'ok'
     or public.tv_pair_room(pg_temp.a(), current_setting('test.r')::uuid, (select t.code from private.tv_start(repeat('5052', 16)) t)) <> 'room_full' then
    raise exception 'FAIL 5: an area takes 20 TVs'; end if;
end $$;
\echo 'PASS 5: an area''s TV pairs, takes opinions, and asks for nothing'

-- ===== 6. A guest in the restaurant says their room, and is not asked again ====
do $$
declare
  code text := (select opinion_code from public.rooms where id = current_setting('test.r')::uuid);
  v_room uuid := (select id from public.rooms where venue_id = pg_temp.a() and number = '101');
  v_guest uuid; v_stay uuid; h text := repeat('5060', 16); w text;
begin
  insert into public.guests (venue_id, name, phone) values (pg_temp.a(), 'Said Test', '+2348030009999') returning id into v_guest;
  insert into public.stays (venue_id, guest_id, room_id, visit_number, checked_in_at)
  values (pg_temp.a(), v_guest, v_room, 1, now() - interval '2 days') returning id into v_stay;
  insert into private.tv_devices (token_hash, venue_id, room_id, paired_at) values (h, pg_temp.a(), v_room, now());
  if not (private.tv_show(h) ->> 'opinionsDue')::boolean then raise exception 'FAIL 6: the card was not due'; end if;
  -- A restaurant or a bar asks no room; every other area does (052).
  if (private.opinion_where(code) ->> 'asksRoom')::boolean then raise exception 'FAIL 6: the restaurant asks the room'; end if;
  -- An empty room, one that is not there, and none at all, answer the same.
  foreach w in array array['999', '   ', null, repeat('9', 60)] loop
    if public.opinion_drop(code, 4, null, w) <> 'ok' then raise exception 'FAIL 6: % told something', w; end if;
  end loop;
  if (select opinion_said_at from public.stays where id = v_stay) is not null then
    raise exception 'FAIL 6: another room number touched the stay'; end if;
  if public.opinion_drop(code, 4, 'Nice', ' Room 101 ') <> 'ok' then raise exception 'FAIL 6: not taken'; end if;
  if (select said_room from public.opinions where note = 'Nice') is distinct from '101'
     or (select stay_id from public.opinions where note = 'Nice') is not null then
    raise exception 'FAIL 6: kept wrongly'; end if;
  if (private.tv_show(h) ->> 'opinionsDue')::boolean then raise exception 'FAIL 6: the TV asks again'; end if;
  -- Said by somebody else: the guest's own opinion is still theirs to give.
  if public.opinion_drop((select opinion_code from public.stays where id = v_stay), 2, 'Mine', '7') <> 'ok' then
    raise exception 'FAIL 6: somebody else used up the stay''s opinion'; end if;
  if (select said_room from public.opinions where stay_id = v_stay) is not null then
    raise exception 'FAIL 6: a stay''s own code took a typed room'; end if;
  -- A restaurant alone has no rooms to say: what is typed there is not kept.
  insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, 'Hall screen') returning id into v_room;
  if public.opinion_drop((select opinion_code from public.rooms where id = v_room), 3, 'Alone', '101') <> 'ok' then
    raise exception 'FAIL 6: a restaurant alone was refused'; end if;
  if (select said_room from public.opinions where note = 'Alone') is not null then
    raise exception 'FAIL 6: a restaurant alone kept a room'; end if;
  -- Hotel B's 101 hears nothing of it.
  if exists (select 1 from public.stays where venue_id <> pg_temp.a() and opinion_said_at is not null) then
    raise exception 'FAIL 6: another hotel was touched'; end if;
  if has_column_privilege('authenticated', 'public.stays', 'opinion_said_at', 'update')
     or has_function_privilege('anon', 'public.opinion_drop(text, int, text, text)', 'execute') then
    raise exception 'FAIL 6: open to too many'; end if;
end $$;
\echo 'PASS 6: a room number said in an area stops the TV asking, and nothing else'
rollback;
