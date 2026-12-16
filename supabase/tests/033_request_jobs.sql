-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 033_request_jobs.sql: each request goes to its job (20261216130000,
-- HOTEL-OPS.md item 3). Housekeeping ticks only housekeeping's, the kitchen
-- only room service, the front desk anything, another hotel nothing. The
-- kitchen serves room service with dishes from the menu, at the menu's
-- price, onto the stay's bill, once; a dish of another hotel, a dish with no
-- price, a bad count or a closed stay charges nothing. Made up people;
-- rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000033a1', 'owner-r@test.amara'),
  ('00000000-0000-0000-0000-0000000033a2', 'house-r@test.amara'),
  ('00000000-0000-0000-0000-0000000033a3', 'kitchen-r@test.amara'),
  ('00000000-0000-0000-0000-0000000033a4', 'desk-r@test.amara'),
  ('00000000-0000-0000-0000-0000000033a5', 'owner-s@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a1"}';
select set_config('test.r', public.create_venue('Hotel R')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a5"}';
select set_config('test.s', public.create_venue('Hotel S')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.r')::uuid, '00000000-0000-0000-0000-0000000033a2', 'housekeeping'),
  (current_setting('test.r')::uuid, '00000000-0000-0000-0000-0000000033a3', 'kitchen'),
  (current_setting('test.r')::uuid, '00000000-0000-0000-0000-0000000033a4', 'front_desk');
insert into public.rooms (venue_id, number) values
  (current_setting('test.r')::uuid, '601'), (current_setting('test.r')::uuid, '602');
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
select repeat(case number when '601' then 'd1' else 'd2' end, 32), venue_id, id, now()
from public.rooms where venue_id = current_setting('test.r')::uuid;
insert into public.guests (venue_id, name, phone) values
  (current_setting('test.r')::uuid, 'Guest R', '+2348030000331'),
  (current_setting('test.r')::uuid, 'Guest T', '+2348030000332');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 1 from public.guests g
join public.rooms r on r.venue_id = g.venue_id
  and r.number = case g.name when 'Guest R' then '601' else '602' end
where g.venue_id = current_setting('test.r')::uuid;
insert into public.dishes (venue_id, section, name, price_minor) values
  (current_setting('test.r')::uuid, 'Mains', 'Jollof rice', 450000),
  (current_setting('test.r')::uuid, 'Drinks', 'Chapman', 250000),
  (current_setting('test.r')::uuid, 'Mains', 'Chef''s special', null),
  (current_setting('test.s')::uuid, 'Mains', 'Fried rice', 500000);
select set_config('test.d' || md5(name), id::text, true) from public.dishes
where venue_id in (current_setting('test.r')::uuid, current_setting('test.s')::uuid);
-- Read from what was kept above, so another hotel's dish keeps its real id
-- even for someone who cannot see it.
create function pg_temp.dish(n text) returns text language sql as $$
  select current_setting('test.d' || md5(n)) $$;
create function pg_temp.req(room text, k text) returns uuid language sql as $$
  select q.id from public.concierge_requests q join public.rooms r on r.id = q.room_id
  where r.number = room and q.kind = k $$;
create function pg_temp.charges() returns bigint language sql as $$
  select coalesce(sum(amount_minor), 0) from public.stay_charges
  where venue_id = current_setting('test.r')::uuid $$;
grant execute on function pg_temp.dish(text), pg_temp.req(text, text), pg_temp.charges()
  to authenticated;

-- Room 601 asks for towels, room service and a taxi; 602 for room service.
set local role service_role;
select public.tv_ask(repeat('d1', 32), 'towels', null), public.tv_ask(repeat('d1', 32), 'room_service', null),
       public.tv_ask(repeat('d1', 32), 'taxi', 'now'), public.tv_ask(repeat('d2', 32), 'room_service', null);
reset role;
select set_config('test.towels', pg_temp.req('601', 'towels')::text, true),
       set_config('test.food', pg_temp.req('601', 'room_service')::text, true),
       set_config('test.taxi', pg_temp.req('601', 'taxi')::text, true),
       set_config('test.food2', pg_temp.req('602', 'room_service')::text, true);

-- ===== 1. Each job ticks its own; the desk ticks anything ====================
set local role authenticated;
create function pg_temp.refused(who text, q text, why text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
  begin
    perform public.concierge_done(current_setting(q)::uuid);
    raise exception 'FAIL 1: %', why;
  exception when insufficient_privilege then null; end;
end $$;
do $$
begin
  perform pg_temp.refused('00000000-0000-0000-0000-0000000033a2', 'test.food', 'housekeeping ticked room service');
  perform pg_temp.refused('00000000-0000-0000-0000-0000000033a2', 'test.taxi', 'housekeeping ticked a taxi');
  perform pg_temp.refused('00000000-0000-0000-0000-0000000033a3', 'test.towels', 'the kitchen ticked towels');
  perform pg_temp.refused('00000000-0000-0000-0000-0000000033a5', 'test.towels', 'another hotel ticked a request');
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a2"}';
select public.concierge_done(current_setting('test.towels')::uuid);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a4"}';
select public.concierge_done(current_setting('test.taxi')::uuid);
\echo 'PASS 1: housekeeping and the kitchen tick their own only, the desk anything, another hotel nothing'

-- ===== 2. Room service served onto the bill, once ============================
-- Each refusal charges nothing, then the kitchen serves for real.
create function pg_temp.bad(q text, items jsonb, want text) returns void language plpgsql as $$
begin
  begin
    perform public.request_served(current_setting(q)::uuid, items);
    raise exception 'FAIL 2: % was taken', items;
  exception when others then
    if sqlerrm <> want then raise exception 'FAIL 2: % answered %, not %', items, sqlerrm, want; end if;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a2"}';
do $$
begin
  perform pg_temp.bad('test.food', '[]', 'You cannot mark this request');
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a3"}';
do $$
begin
  perform pg_temp.bad('test.food', jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Jollof rice'), 'qty', 1),
    jsonb_build_object('dish', pg_temp.dish('Fried rice'), 'qty', 1)), 'bad_items');
  perform pg_temp.bad('test.food', jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Chef''s special'), 'qty', 1)), 'no_price');
  perform pg_temp.bad('test.food', jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Jollof rice'), 'qty', 0)), 'bad_items');
  perform pg_temp.bad('test.food', jsonb_build_array(jsonb_build_object('dish', 'not-a-dish', 'qty', 1)), 'bad_items');
end $$;
-- The kitchen never reads the bill: it is counted as the database.
reset role;
do $$
begin
  if pg_temp.charges() <> 0 then raise exception 'FAIL 2: a refused try charged %', pg_temp.charges(); end if;
end $$;
set local role authenticated;
select set_config('test.at', public.request_served(current_setting('test.food')::uuid,
  jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Jollof rice'), 'qty', 2),
                    jsonb_build_object('dish', pg_temp.dish('Chapman'), 'qty', 1)))::text, true);
do $$
begin
  if public.request_served(current_setting('test.food')::uuid,
       jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Chapman'), 'qty', 1)))
     <> current_setting('test.at')::timestamptz then
    raise exception 'FAIL 2: a second tap gave another time';
  end if;
end $$;
reset role;
do $$
begin
  if pg_temp.charges() <> 1150000 then raise exception 'FAIL 2: charged %, not 1150000', pg_temp.charges(); end if;
  if not exists (select 1 from public.stay_charges where what = '2 × Jollof rice' and area = 'kitchen'
                 and amount_minor = 900000) then
    raise exception 'FAIL 2: the line does not read "2 × Jollof rice" at 9,000';
  end if;
end $$;
set local role authenticated;
\echo 'PASS 2: served at the menu price onto the bill, once; refused tries charge nothing'

-- ===== 3. Not food, a closed stay =============================================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a4"}';
do $$
begin
  perform pg_temp.bad('test.towels', '[]', 'not_food');
end $$;
reset role;
update public.stays set checked_out_at = now()
where room_id = (select id from public.rooms where number = '602' and venue_id = current_setting('test.r')::uuid);
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000033a3"}';
do $$
begin
  perform pg_temp.bad('test.food2', jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Chapman'), 'qty', 1)), 'stay_closed');
  if public.request_served(current_setting('test.food2')::uuid, '[]') is null then
    raise exception 'FAIL 3: a closed stay''s request could not be marked done with nothing';
  end if;
end $$;
\echo 'PASS 3: only room service is served; a closed stay is never charged'

reset role;
rollback;
