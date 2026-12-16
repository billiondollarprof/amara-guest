-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 034_tv_menu.sql: the kitchen's menu on the TV (20261216150000, HOTEL-OPS.md
-- item 4). The TV is offered only this hotel's priced dishes that are on;
-- an order is dish ids and counts only, from a room with a guest, one
-- waiting at a time; another hotel's dish, a sold out one, a price or free
-- text is refused; the kitchen reads the order. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000034a1', 'owner-m@test.amara'),
  ('00000000-0000-0000-0000-0000000034a2', 'kitchen-m@test.amara'),
  ('00000000-0000-0000-0000-0000000034a5', 'owner-n@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000034a1"}';
select set_config('test.m', public.create_venue('Hotel M')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000034a5"}';
select set_config('test.n', public.create_venue('Hotel N')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.m')::uuid, '00000000-0000-0000-0000-0000000034a2', 'kitchen');
insert into public.rooms (venue_id, number) values
  (current_setting('test.m')::uuid, '701'), (current_setting('test.m')::uuid, '702');
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
select repeat(case number when '701' then 'e1' else 'e2' end, 32), venue_id, id, now()
from public.rooms where venue_id = current_setting('test.m')::uuid;
-- A guest in 701 only; 702 is empty.
insert into public.guests (venue_id, name, phone) values
  (current_setting('test.m')::uuid, 'Guest M', '+2348030000341');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 1 from public.guests g
join public.rooms r on r.venue_id = g.venue_id and r.number = '701'
where g.venue_id = current_setting('test.m')::uuid;
insert into public.dishes (venue_id, section, name, price_minor, sold_out, archived_at) values
  (current_setting('test.m')::uuid, 'Mains', 'Jollof rice', 450000, false, null),
  (current_setting('test.m')::uuid, 'Drinks', 'Chapman', 250000, false, null),
  (current_setting('test.m')::uuid, 'Mains', 'Pepper soup', 300000, true, null),
  (current_setting('test.m')::uuid, 'Mains', 'Chef''s special', null, false, null),
  (current_setting('test.m')::uuid, 'Mains', 'Old dish', 100000, false, now()),
  (current_setting('test.n')::uuid, 'Mains', 'Fried rice', 500000, false, null);
select set_config('test.d' || md5(name), id::text, true) from public.dishes
where venue_id in (current_setting('test.m')::uuid, current_setting('test.n')::uuid);
create function pg_temp.dish(n text) returns text language sql as $$
  select current_setting('test.d' || md5(n)) $$;
create function pg_temp.line(n text, q integer) returns jsonb language sql as $$
  select jsonb_build_object('dish', pg_temp.dish(n), 'qty', q) $$;
create function pg_temp.waiting() returns bigint language sql as $$
  select count(*) from public.concierge_requests
  where venue_id = current_setting('test.m')::uuid and done_at is null $$;
grant execute on function pg_temp.dish(text), pg_temp.line(text, integer), pg_temp.waiting()
  to authenticated, service_role;

-- ===== 1. The TV is offered this hotel's dishes that are on, with prices =====
set local role service_role;
do $$
declare
  v_menu jsonb := public.tv_concierge(repeat('e1', 32)) -> 'menu';
  v_names text;
begin
  select string_agg(m ->> 'name', ',' order by m ->> 'name') into v_names
  from jsonb_array_elements(v_menu) m;
  if v_names is distinct from 'Chapman,Jollof rice' then
    raise exception 'FAIL 1: the TV was offered %', v_names;
  end if;
  if not exists (select 1 from jsonb_array_elements(v_menu) m
                 where m ->> 'name' = 'Jollof rice' and (m ->> 'priceMinor')::bigint = 450000) then
    raise exception 'FAIL 1: the price did not come with the dish';
  end if;
end $$;
\echo 'PASS 1: the menu on the TV is this hotel''s priced dishes that are on'

-- ===== 2. Bad orders are refused and leave nothing ============================
create function pg_temp.said(token text, items jsonb, want text) returns void language plpgsql as $$
declare v_word text := public.tv_order(token, items);
begin
  if v_word is distinct from want then
    raise exception 'FAIL 2: % answered %, not %', items, v_word, want;
  end if;
end $$;
do $$
begin
  perform pg_temp.said(repeat('e1', 32), jsonb_build_array(pg_temp.line('Fried rice', 1)), 'bad');
  perform pg_temp.said(repeat('e1', 32), jsonb_build_array(pg_temp.line('Old dish', 1)), 'bad');
  perform pg_temp.said(repeat('e1', 32), jsonb_build_array(pg_temp.line('Pepper soup', 1)), 'sold_out');
  perform pg_temp.said(repeat('e1', 32), jsonb_build_array(pg_temp.line('Chef''s special', 1)), 'sold_out');
  perform pg_temp.said(repeat('e1', 32), jsonb_build_array(pg_temp.line('Jollof rice', 0)), 'bad');
  perform pg_temp.said(repeat('e1', 32), jsonb_build_array(pg_temp.line('Jollof rice', 21)), 'bad');
  perform pg_temp.said(repeat('e1', 32), '[]', 'bad');
  perform pg_temp.said(repeat('e1', 32), '"Jollof rice"', 'bad');
  perform pg_temp.said(repeat('e1', 32), '[1, 2]', 'bad');
  perform pg_temp.said(repeat('e1', 32),
    jsonb_build_array(pg_temp.line('Jollof rice', 1) || '{"price": 1}'), 'bad');
  perform pg_temp.said(repeat('e1', 32),
    jsonb_build_array(pg_temp.line('Jollof rice', 1), pg_temp.line('Jollof rice', 2)), 'bad');
  perform pg_temp.said(repeat('e2', 32), jsonb_build_array(pg_temp.line('Jollof rice', 1)), 'no_guest');
  perform pg_temp.said(repeat('zz', 32), jsonb_build_array(pg_temp.line('Jollof rice', 1)), 'unknown');
end $$;
-- Counted as the test itself: on Supabase the Worker's role cannot read the
-- table, only call the functions.
reset role;
do $$
begin
  if pg_temp.waiting() <> 0 then raise exception 'FAIL 2: a refused order was kept'; end if;
end $$;
set local role service_role;
\echo 'PASS 2: another hotel''s dish, sold out, unpriced, bad counts, a price or no guest: refused'

-- ===== 3. An order is kept once; the kitchen reads it =========================
do $$
begin
  perform pg_temp.said(repeat('e1', 32),
    jsonb_build_array(pg_temp.line('Jollof rice', 2), pg_temp.line('Chapman', 1)), 'ok');
  perform pg_temp.said(repeat('e1', 32), jsonb_build_array(pg_temp.line('Chapman', 1)), 'asked');
end $$;
reset role;
do $$
begin
  if pg_temp.waiting() <> 1 then raise exception 'FAIL 3: % orders waiting', pg_temp.waiting(); end if;
end $$;
set local role service_role;
-- Switched off by the hotel: refused.
reset role;
update public.venues set concierge_off = '{room_service}' where id = current_setting('test.m')::uuid;
set local role service_role;
do $$
begin
  perform pg_temp.said(repeat('e1', 32), jsonb_build_array(pg_temp.line('Chapman', 1)), 'off');
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000034a2"}';
do $$
declare v_items jsonb;
begin
  select items into v_items from public.concierge_requests
  where venue_id = current_setting('test.m')::uuid and kind = 'room_service';
  if v_items is distinct from jsonb_build_array(
       pg_temp.line('Jollof rice', 2) || '{"name": "Jollof rice"}',
       pg_temp.line('Chapman', 1) || '{"name": "Chapman"}') then
    raise exception 'FAIL 3: the kitchen read %', v_items;
  end if;
end $$;
-- Another hotel reads nothing of it.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000034a5"}';
do $$
begin
  if exists (select 1 from public.concierge_requests where venue_id = current_setting('test.m')::uuid) then
    raise exception 'FAIL 3: another hotel read the order';
  end if;
end $$;
\echo 'PASS 3: an order is kept once, the kitchen reads it, another hotel does not'

rollback;
