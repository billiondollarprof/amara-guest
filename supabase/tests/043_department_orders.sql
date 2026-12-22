-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 043_department_orders.sql: orders by phone and each department's own sales
-- and payments (20261222120000). The kitchen finds a guest, orders from its
-- own menu only, sees only its own lines, and takes payment only where the
-- hotel allows it and never more than is owed. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000043a1', 'admin-p@test.amara'),
  ('00000000-0000-0000-0000-0000000043a2', 'desk-p@test.amara'),
  ('00000000-0000-0000-0000-0000000043a3', 'kitchen-p@test.amara'),
  ('00000000-0000-0000-0000-0000000043a4', 'bar-p@test.amara'),
  ('00000000-0000-0000-0000-0000000043a5', 'keeper-p@test.amara'),
  ('00000000-0000-0000-0000-0000000043a9', 'admin-q@test.amara');
create function pg_temp.be(p text) returns void language sql as $$
  select set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-0000000043' || p || '"}', true); $$;
create function pg_temp.s() returns uuid language sql as $$ select current_setting('test.s')::uuid $$;
create function pg_temp.v() returns uuid language sql as $$ select current_setting('test.v')::uuid $$;
-- Runs the words; answers 'ok', or the message it was refused with.
create function pg_temp.try(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return sqlerrm; end; $$;

set local role authenticated;
select pg_temp.be('a9');
select set_config('test.other', public.create_venue('Hotel Q')::text, true);
select pg_temp.be('a1');
select set_config('test.v', public.create_venue('Hotel P')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role, full_name) values
  (pg_temp.v(), '00000000-0000-0000-0000-0000000043a2', 'front_desk', 'Desk'),
  (pg_temp.v(), '00000000-0000-0000-0000-0000000043a3', 'kitchen', 'Cook'),
  (pg_temp.v(), '00000000-0000-0000-0000-0000000043a4', 'bar', 'Barman'),
  (pg_temp.v(), '00000000-0000-0000-0000-0000000043a5', 'housekeeping', 'Keeper');
insert into public.room_types (venue_id, name, price_minor) values (pg_temp.v(), 'Deluxe', 5000000);
insert into public.rooms (venue_id, number, room_type_id)
select pg_temp.v(), n, (select id from public.room_types where venue_id = pg_temp.v())
from unnest(array['801', '802']) n;
insert into public.dishes (id, venue_id, section, name, price_minor, department, sold_out) values
  ('00000000-0000-4000-8000-0000000043d1', pg_temp.v(), 'Mains', 'Jollof rice', 450000, 'kitchen', false),
  ('00000000-0000-4000-8000-0000000043d2', pg_temp.v(), 'Drinks', 'Chapman', 250000, 'bar', false),
  ('00000000-0000-4000-8000-0000000043d3', pg_temp.v(), 'Mains', 'Pepper soup', 300000, 'kitchen', true),
  ('00000000-0000-4000-8000-0000000043d4', current_setting('test.other')::uuid, 'Mains', 'Theirs', 100, 'kitchen', false);
set local role authenticated;
select pg_temp.be('a2');
select set_config('test.s', (select stay_id from public.check_in(pg_temp.v(),
  (select id from public.rooms where venue_id = pg_temp.v() and number = '801'),
  'Ada Test', '+2348031234567'))::text, true);
select set_config('test.t', (select stay_id from public.check_in(pg_temp.v(),
  (select id from public.rooms where venue_id = pg_temp.v() and number = '802'), 'Obi Test'))::text, true);

-- ===== 1. The kitchen finds a guest; nobody else's job does ===================
select pg_temp.be('a3');
do $$ begin
  if (select count(*) from public.department_guests(pg_temp.v(), 'kitchen')) <> 2
     or (select guest from public.department_guests(pg_temp.v(), 'kitchen', ' ada ')) <> 'Ada Test'
     or (select guest from public.department_guests(pg_temp.v(), 'kitchen', '802')) <> 'Obi Test'
     or (select guest from public.department_guests(pg_temp.v(), 'kitchen', '0803 123 4567')) <> 'Ada Test' then
    raise exception 'FAIL 1: the kitchen cannot find a guest by name, room or phone';
  end if;
  -- A few digits of a phone number find nobody.
  if exists (select 1 from public.department_guests(pg_temp.v(), 'kitchen', '34567')) then
    raise exception 'FAIL 1: part of a phone number found a guest';
  end if;
  if pg_temp.try(format('select * from public.department_guests(%L, ''bar'')', pg_temp.v())) = 'ok'
     or pg_temp.try(format('select public.department_bill(%L, ''bar'')', pg_temp.s())) = 'ok' then
    raise exception 'FAIL 1: the kitchen read the bar''s sales';
  end if;
  if exists (select 1 from public.stays) or exists (select 1 from public.guests)
     or exists (select 1 from public.payments) then
    raise exception 'FAIL 1: the kitchen can read guests, stays or payments whole';
  end if;
end $$;
select pg_temp.be('a5');
do $$ begin
  if pg_temp.try(format('select * from public.department_guests(%L, ''kitchen'')', pg_temp.v())) = 'ok' then
    raise exception 'FAIL 1: housekeeping read the kitchen''s guests';
  end if;
end $$;
select pg_temp.be('a9');
do $$ begin
  if pg_temp.try(format('select * from public.department_guests(%L, ''kitchen'')', pg_temp.v())) = 'ok'
     or pg_temp.try(format('select public.department_bill(%L, ''kitchen'')', pg_temp.s())) = 'ok'
     or pg_temp.try(format('select public.pay_department(%L, ''kitchen'', 100, ''cash'')', pg_temp.s())) = 'ok'
     or pg_temp.try(format('select public.set_department_pays(%L, ''kitchen'', true)', pg_temp.v())) = 'ok' then
    raise exception 'FAIL 1: another hotel reached this one';
  end if;
end $$;
\echo 'PASS 1: a department finds the guests in house, and nobody else does'

-- ===== 2. A phone order: its own menu only, once ==============================
select pg_temp.be('a3');
create function pg_temp.ask(p_job text, p_items text) returns text language sql as $$
  select pg_temp.try(format('select public.phone_order(%L, %L, %L)', pg_temp.s(), p_job, p_items)) $$;
do $$ begin
  if pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d2","qty":1}]') <> 'bad_items' then
    raise exception 'FAIL 2: the kitchen ordered the bar''s drink'; end if;
  if pg_temp.ask('bar', '[{"dish":"00000000-0000-4000-8000-0000000043d2","qty":1}]') = 'ok' then
    raise exception 'FAIL 2: the kitchen ordered as the bar'; end if;
  if pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d4","qty":1}]') <> 'bad_items' then
    raise exception 'FAIL 2: another hotel''s dish was ordered'; end if;
  if pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d3","qty":1}]') <> 'sold_out' then
    raise exception 'FAIL 2: a sold out dish was ordered'; end if;
  if pg_temp.ask('kitchen', '[]') <> 'bad_items'
     or pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d1","qty":0}]') <> 'bad_items'
     or pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d1","qty":1,"price":1}]') <> 'bad_items' then
    raise exception 'FAIL 2: an empty order, a zero count or a typed price passed'; end if;
  if pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d1","qty":2}]') <> 'ok' then
    raise exception 'FAIL 2: a good order was refused'; end if;
  if pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d1","qty":2}]') <> 'just_ordered' then
    raise exception 'FAIL 2: a double tap ordered twice'; end if;
end $$;
select pg_temp.be('a9');
do $$ begin
  if pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d1","qty":1}]') = 'ok' then
    raise exception 'FAIL 2: another hotel ordered for this guest'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.concierge_requests where stay_id = pg_temp.s() and kind = 'room_service'
      and stage = 'new' and taken_by = '00000000-0000-0000-0000-0000000043a3'
      and items = '[{"dish":"00000000-0000-4000-8000-0000000043d1","qty":2,"name":"Jollof rice"}]') <> 1 then
    raise exception 'FAIL 2: the order did not join the list once, with who took it'; end if;
  if exists (select 1 from public.stay_charges where stay_id = pg_temp.s()) then
    raise exception 'FAIL 2: the order was charged before it was served'; end if;
end $$;
set local role authenticated;
select pg_temp.be('a3');
select public.request_served((select id from public.concierge_requests where stay_id = pg_temp.s()), '[]');
-- The desk takes a drinks order for the bar, and the bar serves it.
select pg_temp.be('a2');
do $$ begin
  if pg_temp.ask('bar', '[{"dish":"00000000-0000-4000-8000-0000000043d2","qty":1}]') <> 'ok' then
    raise exception 'FAIL 2: the desk could not take an order for the bar'; end if;
end $$;
select pg_temp.be('a4');
select public.request_served((select id from public.concierge_requests
  where stay_id = pg_temp.s() and kind = 'bar_service'), '[]');
\echo 'PASS 2: a phone order is from its own menu, joins the list once, and is charged when served'

-- ===== 3. A department sees only its own sales ================================
select pg_temp.be('a3');
do $$ declare b jsonb := public.department_bill(pg_temp.s(), 'kitchen'); begin
  if jsonb_array_length(b -> 'charges') <> 1 or b -> 'charges' -> 0 ->> 'what' <> '2 × Jollof rice'
     or (b ->> 'owed_minor')::bigint <> 900000 or b::text like '%Chapman%'
     or b::text like '%234803%' or b::text like '%5000000%' then
    raise exception 'FAIL 3: the kitchen''s bill is wrong or says too much: %', b; end if;
  if (b ->> 'takes_payment')::boolean then
    raise exception 'FAIL 3: a department takes payment before the hotel allows it'; end if;
end $$;
\echo 'PASS 3: a department sees its own lines, never a phone number, the room or another''s'

-- ===== 4. Payments: allowed first, never too much, once =======================
create function pg_temp.pay(p_job text, p_n bigint, p_how text default 'cash') returns text language sql as $$
  select pg_temp.try(format('select public.pay_department(%L, %L, %s, %L)',
    pg_temp.s(), p_job, coalesce(p_n::text, 'null'), p_how)) $$;
do $$ begin
  if pg_temp.pay('kitchen', 900000) <> 'desk_collects' then
    raise exception 'FAIL 4: the kitchen took a payment before it was allowed'; end if;
  if pg_temp.try(format('select public.set_department_pays(%L, ''kitchen'', true)', pg_temp.v())) = 'ok' then
    raise exception 'FAIL 4: the kitchen allowed itself to take payment'; end if;
end $$;
select pg_temp.be('a2');
do $$ begin
  if pg_temp.try(format('select public.set_department_pays(%L, ''kitchen'', true)', pg_temp.v())) = 'ok' then
    raise exception 'FAIL 4: the front desk changed who takes payment'; end if;
end $$;
select pg_temp.be('a1');
select public.set_department_pays(pg_temp.v(), 'kitchen', true);
select pg_temp.be('a3');
do $$ begin
  if pg_temp.pay('kitchen', 900001) <> 'too_much' or pg_temp.pay('kitchen', 0) <> 'bad_amount'
     or pg_temp.pay('kitchen', -5) <> 'bad_amount' or pg_temp.pay('kitchen', null) <> 'bad_amount'
     or pg_temp.pay('kitchen', 100, 'barter') <> 'bad_method' or pg_temp.pay('bar', 100) = 'ok' then
    raise exception 'FAIL 4: a bad payment passed'; end if;
  if pg_temp.pay('kitchen', 400000) <> 'ok' then raise exception 'FAIL 4: a good payment was refused'; end if;
  if pg_temp.pay('kitchen', 400000) <> 'just_recorded' then
    raise exception 'FAIL 4: a double tap took the money twice'; end if;
  if (public.department_bill(pg_temp.s(), 'kitchen') ->> 'owed_minor')::bigint <> 500000 then
    raise exception 'FAIL 4: what the kitchen is owed did not drop'; end if;
end $$;
-- The bar was not allowed: only the kitchen was.
select pg_temp.be('a4');
do $$ begin
  if pg_temp.pay('bar', 250000) <> 'desk_collects' then
    raise exception 'FAIL 4: allowing the kitchen allowed the bar'; end if;
end $$;
-- One night, the rice and the drink, less the kitchen's 4,000.
select pg_temp.be('a2');
do $$ begin
  if public.stay_owed(pg_temp.s()) <> 5000000 + 900000 + 250000 - 400000 then
    raise exception 'FAIL 4: the guest''s whole bill does not count the kitchen''s payment'; end if;
  -- The desk takes the bar's money, then the rest of the bill.
  if pg_temp.pay('bar', 250000) <> 'ok' then raise exception 'FAIL 4: the desk could not take the bar''s money'; end if;
  perform public.record_payment(pg_temp.s(), 5500000, 'card');
end $$;
select pg_temp.be('a3');
do $$ begin
  if (public.department_bill(pg_temp.s(), 'kitchen') ->> 'owed_minor')::bigint <> 0
     or pg_temp.pay('kitchen', 1000) <> 'too_much' then
    raise exception 'FAIL 4: a bill settled at the desk can be collected again'; end if;
end $$;
select pg_temp.be('a1');
do $$ begin
  if not exists (select 1 from public.takings_people(pg_temp.v()) where full_name = 'Cook') then
    raise exception 'FAIL 4: admin cannot pick the cook who took a payment'; end if;
end $$;
\echo 'PASS 4: a department takes payment only when allowed, never too much, once'

-- ===== 5. A guest who has left ================================================
reset role;
update public.stays set checked_out_at = now() where id = pg_temp.s();
set local role authenticated;
select pg_temp.be('a3');
do $$ begin
  if pg_temp.ask('kitchen', '[{"dish":"00000000-0000-4000-8000-0000000043d1","qty":1}]') = 'ok'
     or pg_temp.pay('kitchen', 100) = 'ok'
     or pg_temp.try(format('select public.department_bill(%L, ''kitchen'')', pg_temp.s())) = 'ok' then
    raise exception 'FAIL 5: a guest who has left was ordered for, charged or read'; end if;
end $$;
\echo 'PASS 5: nothing more happens to a guest who has left'
rollback;
