-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 051_picture_labels.sql: labels, no picture twice, a dish's picture, what each
-- TV plays, and an admin's title. Made up only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000051' || n)::uuid, 'a51' || n || '@test.amara'
from unnest(array['a1','a2','b1']) n;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000051a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '101');
insert into public.dishes (venue_id, section, name, price_minor, department) values
  (current_setting('test.a')::uuid, 'Mains', 'Jollof', 500000, 'kitchen'),
  (current_setting('test.a')::uuid, 'Mains', 'Fish', 900000, 'kitchen'),
  (current_setting('test.a')::uuid, 'Drinks', 'Chapman', 200000, 'bar');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000051b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.dishes (venue_id, section, name) values (current_setting('test.b')::uuid, 'Mains', 'Theirs');
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000051a2', 'front_desk');
create function pg_temp.be(who text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000051' || who)::text, true) $$;
create function pg_temp.a() returns uuid language sql as $$ select current_setting('test.a')::uuid $$;
create function pg_temp.p(n int) returns text language sql as $$ select lpad(n::text, 64, '0') $$;
create function pg_temp.dish(n text) returns uuid language sql as $$ select id from public.dishes where name = n and venue_id in (pg_temp.a(), current_setting('test.b')::uuid) $$;
create function pg_temp.no(q text) returns text language plpgsql as $$
begin execute q; return 'allowed'; exception when others then return sqlstate || ' ' || sqlerrm; end $$;
-- Adds picture n all the way, as the Worker does. Null when it was there already.
create function pg_temp.add(n int, label text, dish text default null) returns uuid language plpgsql as $$
declare t jsonb := public.picture_ticket(pg_temp.a(), label, pg_temp.p(n), pg_temp.dish(dish));
begin
  if t ? 'already' then return null; end if;
  perform private.photo_ready(private.photo_take(t ->> 'ticket') ->> 'key');
  return (t ->> 'id')::uuid;
end $$;

-- ===== 1. Only admin access, only this venue ===================================
do $$
begin
  perform pg_temp.be('a2');
  if pg_temp.no('select pg_temp.add(1, ''gym'')') not like '42501%' then raise exception 'FAIL 1: front desk'; end if;
  perform pg_temp.be('b1');
  if pg_temp.no('select pg_temp.add(1, ''gym'')') not like '42501%' then raise exception 'FAIL 1: hotel B'; end if;
  perform pg_temp.be('a1');
  if pg_temp.no('select pg_temp.add(1, ''dish'', ''Theirs'')') not like '42501%' then
    raise exception 'FAIL 1: a dish of hotel B'; end if;
  if pg_temp.no('select pg_temp.add(1, ''spa'')') not like '23514%'
     or pg_temp.no('select pg_temp.add(1, null)') not like '22023%'
     or pg_temp.no('select pg_temp.add(1, ''dish'')') not like '22023%' then
    raise exception 'FAIL 1: a label that is not one'; end if;
end $$;
\echo 'PASS 1: admin access only, own venue only, real labels only'

-- ===== 2. The same picture is not added twice, and 4 to a label ================
do $$
declare t jsonb; first uuid;
begin
  first := pg_temp.add(1, 'gym');
  t := public.picture_ticket(pg_temp.a(), 'rooms', pg_temp.p(1));
  if t ->> 'already' is distinct from 'gym' or t ? 'ticket' then raise exception 'FAIL 2: added twice: %', t; end if;
  -- One that never arrived does not stand in the way.
  perform public.picture_ticket(pg_temp.a(), 'gym', pg_temp.p(2));
  if pg_temp.add(2, 'gym') is null then raise exception 'FAIL 2: an unfinished one blocks'; end if;
  perform pg_temp.add(3, 'gym'), pg_temp.add(4, 'gym');
  if pg_temp.no('select pg_temp.add(5, ''gym'')') not like '%label_full%' then raise exception 'FAIL 2: a fifth'; end if;
  perform pg_temp.add(5, 'rooms');
  if pg_temp.no('update public.venue_photos set label = ''gym'' where print = pg_temp.p(5)') not like '%label_full%' then
    raise exception 'FAIL 2: a fifth, moved in'; end if;
  update public.venue_photos set archived_at = now() where id = first;
  if pg_temp.add(1, 'gym') is null then raise exception 'FAIL 2: a removed one could not come again'; end if;
  if pg_temp.no(format('update public.venue_photos set archived_at = null where id = %L', first)) = 'allowed' then
    raise exception 'FAIL 2: put back beside its twin'; end if;
  if pg_temp.no('update public.venue_photos set label = ''dish'' where print = pg_temp.p(5)') not like '22023%' then
    raise exception 'FAIL 2: a picture became a dish'; end if;
end $$;
set local role authenticated;
do $$
begin
  if pg_temp.no('select print from public.venue_photos') not like '42501%' then raise exception 'FAIL 2: fingerprints are open'; end if;
end $$;
reset role;
\echo 'PASS 2: no picture twice, 4 to a label'

-- ===== 3. A dish's picture =====================================================
do $$
declare one uuid; two uuid;
begin
  one := pg_temp.add(10, 'dish', 'Jollof');
  if (select photo_id from public.dishes where id = pg_temp.dish('Jollof')) is distinct from one then
    raise exception 'FAIL 3: the dish did not get it'; end if;
  -- The same bytes for another dish: used, not uploaded.
  if pg_temp.add(10, 'dish', 'Fish') is not null then raise exception 'FAIL 3: added again'; end if;
  if (select photo_id from public.dishes where id = pg_temp.dish('Fish')) is distinct from one then
    raise exception 'FAIL 3: the picture there was not used'; end if;
  two := pg_temp.add(11, 'dish', 'Jollof');
  if (select archived_at from public.venue_photos where id = one) is not null then
    raise exception 'FAIL 3: put away while Fish has it'; end if;
  update public.dishes set photo_id = null where id = pg_temp.dish('Fish');
  if (select archived_at from public.venue_photos where id = one) is null then
    raise exception 'FAIL 3: nobody has it and it was kept'; end if;
  -- A gym picture on a dish stays a gym picture when the dish lets go.
  perform pg_temp.add(2, 'dish', 'Fish');
  update public.dishes set photo_id = null where id = pg_temp.dish('Fish');
  if (select archived_at from public.venue_photos where print = pg_temp.p(2) and label = 'gym') is not null then
    raise exception 'FAIL 3: the gym lost its picture'; end if;
  if pg_temp.no(format('update public.dishes set photo_id = %L where id = pg_temp.dish(''Theirs'')', two)) not like '23503%' then
    raise exception 'FAIL 3: hotel B''s dish took hotel A''s picture'; end if;
end $$;
\echo 'PASS 3: a dish has a picture, shared not doubled, put away when nobody uses it'

-- ===== 4. What each TV plays ===================================================
create function pg_temp.plays(where_ text) returns text language plpgsql as $$
declare h text := md5(where_) || md5(where_ || '2'); s jsonb; r uuid;
begin
  if not exists (select 1 from private.tv_devices where token_hash = h) then
    r := case when where_ = 'room' then (select id from public.rooms where venue_id = pg_temp.a() and number = '101')
         else public.tv_area(pg_temp.a(), where_) end;
    perform public.tv_pair_room(pg_temp.a(), r, (select t.code from private.tv_start(h) t));
  end if;
  s := private.tv_show(h);
  return coalesce((select string_agg(coalesce(p.label, '-'), ',' order by x.n)
      from jsonb_array_elements(s -> 'photos') with ordinality x(v, n)
      join public.venue_photos p on p.object_key = x.v ->> 'key'), '')
    || ' | ' || coalesce((select string_agg(d ->> 'name' || case when d ->> 'photo' is null then '' else '*' end, ',' order by d ->> 'name')
      from jsonb_array_elements(s -> 'dishes') d), '');
end $$;
do $$
declare got text;
begin
  got := pg_temp.plays('room');
  if got !~ '^((gym|rooms),?){5} \| $' then raise exception 'FAIL 4: room: %', got; end if;
  if pg_temp.plays('gym') <> 'gym,gym,gym,gym,rooms | ' then raise exception 'FAIL 4: gym: %', pg_temp.plays('gym'); end if;
  if pg_temp.plays('restaurant') <> ' | Chapman,Fish,Jollof*' then raise exception 'FAIL 4: restaurant: %', pg_temp.plays('restaurant'); end if;
  if pg_temp.plays('bar') <> ' | Chapman' then raise exception 'FAIL 4: bar: %', pg_temp.plays('bar'); end if;
  if pg_temp.plays('adverts') !~ 'gym' then raise exception 'FAIL 4: no adverts, nothing plays'; end if;
  perform pg_temp.add(20, 'adverts'), pg_temp.add(21, 'bar');
  if pg_temp.plays('adverts') <> 'adverts | ' then raise exception 'FAIL 4: adverts: %', pg_temp.plays('adverts'); end if;
  if pg_temp.plays('room') ~ 'adverts|dish' or pg_temp.plays('gym') ~ 'adverts|dish' then
    raise exception 'FAIL 4: an advert or a dish in a room'; end if;
  if pg_temp.plays('bar') <> 'bar | Chapman' then raise exception 'FAIL 4: bar: %', pg_temp.plays('bar'); end if;
end $$;
\echo 'PASS 4: each TV plays what is its own'

-- ===== 5. Titles for an admin ==================================================
do $$
begin
  perform pg_temp.be('a1');
  perform public.team_update_position(pg_temp.a(), '00000000-0000-0000-0000-0000000051a2', 'Made Up', 'admin',
    true, true, true, true, 'Managing Director', '{}');
  if (select title from public.venue_members where user_id = '00000000-0000-0000-0000-0000000051a2') is distinct from 'Managing Director' then
    raise exception 'FAIL 5: an admin has no title'; end if;
  perform public.team_update_position(pg_temp.a(), '00000000-0000-0000-0000-0000000051a2', 'Made Up', 'front_desk',
    true, true, false, false, 'Managing Director', '{}');
  if (select title from public.venue_members where user_id = '00000000-0000-0000-0000-0000000051a2') is not null then
    raise exception 'FAIL 5: front desk kept the title'; end if;
  -- As an accepted invitation puts it in.
  insert into public.venue_members (venue_id, user_id, role, title)
  values (pg_temp.a(), '00000000-0000-0000-0000-0000000051b1', 'admin', 'Owner / CEO');
  if (select title from public.venue_members where venue_id = pg_temp.a() and role = 'admin' and title is not null) is distinct from 'Owner / CEO' then
    raise exception 'FAIL 5: a new admin lost the title'; end if;
end $$;
\echo 'PASS 5: an admin may have a title, front desk may not'
rollback;
