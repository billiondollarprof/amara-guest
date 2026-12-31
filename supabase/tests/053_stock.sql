-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 053_stock.sql: the store and the bar (20261231150000 to 20261231170000), from a
-- delivery to a drink sold: whose job each step is, the second tap refused,
-- what was given kept apart from what arrived, a sale and its undoing, a count
-- with its gap, waste, and nothing of another hotel's. Made up; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000053a1', 'admin-s@test.amara'),
  ('00000000-0000-0000-0000-0000000053a2', 'desk-s@test.amara'),
  ('00000000-0000-0000-0000-0000000053a3', 'store-s@test.amara'),
  ('00000000-0000-0000-0000-0000000053a4', 'bar-s@test.amara'),
  ('00000000-0000-0000-0000-0000000053a5', 'super-s@test.amara'),
  ('00000000-0000-0000-0000-0000000053a9', 'admin-t@test.amara');
create function pg_temp.be(p text) returns void language sql as $$
  select set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-0000000053' || p || '"}', true); $$;
create function pg_temp.v() returns uuid language sql as $$ select current_setting('test.v')::uuid $$;
create function pg_temp.try(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return sqlerrm; end; $$;
-- Fails with the words unless the two are the same (a missing answer fails too).
create function pg_temp.same(p_what text, p_got text, p_want text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception 'FAIL: % (got %, wanted %)', p_what, p_got, p_want;
  end if;
end; $$;
-- here/usual/start/received/sold/wasted, as the list shows them.
create function pg_temp.row(p_place text, p_name text) returns text language sql as $$
  select concat_ws('/', here, usual, start, received, sold, wasted)
  from public.inventory_list(pg_temp.v(), p_place) where name = p_name $$;
create function pg_temp.item(p_name text) returns uuid language sql as $$
  select id from public.inventory_list(pg_temp.v(), 'store') where name = p_name $$;
-- The 30 seconds pass: every line so far happened a minute ago.
create function pg_temp.later() returns void language sql security definer as $$
  update public.stock_lines set at = at - interval '1 minute';
  update public.stock_asks set asked_at = asked_at - interval '1 minute',
    given_at = given_at - interval '1 minute';
  update public.stock_items set created_at = created_at - interval '1 minute'; $$;

set local role authenticated;
select pg_temp.be('a9');
select set_config('test.other', public.create_venue('Hotel T')::text, true);
select set_config('test.theirs', public.inventory_receive(current_setting('test.other')::uuid, null,
  '{"name":"Their beer","kind":"plain","sells":"bottle","unit":"bottle","pack_size":1,"pack":"bottle"}', 9, null, null)::text, true);
select public.inventory_ask(current_setting('test.other')::uuid, 'bar', format('[{"item_id":"%s","amount":2}]', current_setting('test.theirs'))::jsonb);
select pg_temp.be('a1');
select set_config('test.v', public.create_venue('Hotel S')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role, full_name) values
  (pg_temp.v(), '00000000-0000-0000-0000-0000000053a2', 'front_desk', 'Desk'),
  (pg_temp.v(), '00000000-0000-0000-0000-0000000053a3', 'storekeeper', 'Ada'),
  (pg_temp.v(), '00000000-0000-0000-0000-0000000053a4', 'bar', 'Tunde'),
  (pg_temp.v(), '00000000-0000-0000-0000-0000000053a5', 'supervisor', 'Super');
insert into public.rooms (venue_id, number) values (pg_temp.v(), '801');
insert into public.dishes (id, venue_id, section, name, price_minor, department) values
  ('00000000-0000-4000-8000-0000000053d1', pg_temp.v(), 'Drinks', 'Gin shot', 200000, 'bar'),
  ('00000000-0000-4000-8000-0000000053d2', pg_temp.v(), 'Drinks', 'Gin bottle', 4000000, 'bar'),
  ('00000000-0000-4000-8000-0000000053d3', pg_temp.v(), 'Mains', 'Rice', 300000, 'kitchen'),
  ('00000000-0000-4000-8000-0000000053d4', pg_temp.v(), 'Drinks', 'Water', 50000, 'bar'),
  ('00000000-0000-4000-8000-0000000053d5', current_setting('test.other')::uuid, 'Drinks', 'Theirs', 100, 'bar');
set local role authenticated;

-- ===== 1. A delivery =========================================================
select pg_temp.be('a3');
select pg_temp.same('a new gin comes in', pg_temp.try(format($q$select public.inventory_receive(%L, null,
  '{"name":" Gin ","kind":"spirit","sells":"both","unit":"shot","pack_size":28,"pack":"bottle","bottle_ml":700,"pour_ml":25}',
  280, 'carton', 5)$q$, pg_temp.v())), 'ok');
select pg_temp.same('its shots are in the store', pg_temp.row('store', 'Gin'), '280/280/0/280/0/0');
select pg_temp.same('a second tap', pg_temp.try(format($q$select public.inventory_receive(%L, null,
  '{"name":"gin","kind":"spirit","sells":"both","unit":"shot","pack_size":28,"pack":"bottle"}', 280, null, null)$q$, pg_temp.v())), 'just_received');
select pg_temp.same('the same delivery twice', pg_temp.try(format('select public.inventory_receive(%L, %L, null, 280, null, null)', pg_temp.v(), pg_temp.item('Gin'))), 'just_received');
select pg_temp.later();
select pg_temp.same('a drink we have already', pg_temp.try(format($q$select public.inventory_receive(%L, null,
  '{"name":"GIN","kind":"spirit","sells":"both","unit":"shot","pack_size":28,"pack":"bottle"}', 28, null, null)$q$, pg_temp.v())), 'already_have');
select pg_temp.same('part of a bottle', pg_temp.try(format('select public.inventory_receive(%L, %L, null, 30, null, null)', pg_temp.v(), pg_temp.item('Gin'))), 'bad_amount');
select pg_temp.same('beer sold in shots', pg_temp.try(format($q$select public.inventory_receive(%L, null,
  '{"name":"Beer","kind":"plain","sells":"both","unit":"shot","pack_size":28,"pack":"bottle"}', 28, null, null)$q$, pg_temp.v())), 'bad_item');
-- With a wrong case too: it is refused before anything of it is looked at.
select pg_temp.same('another hotel''s drink', pg_temp.try(format('select public.inventory_receive(%L, %L, null, 5, ''sack'', 0)', pg_temp.v(), current_setting('test.theirs'))), 'bad_item');
select pg_temp.same('water comes in', pg_temp.try(format($q$select public.inventory_receive(%L, null,
  '{"name":"Water","kind":"plain","sells":"bottle","unit":"bottle","pack_size":1,"pack":"bottle"}', 100, null, null)$q$, pg_temp.v())), 'ok');

-- ===== 2. Whose job it is ====================================================
select pg_temp.same('the storekeeper cannot read the bar', pg_temp.try(format('select * from public.inventory_list(%L, ''bar'')', pg_temp.v())), 'This stock is for another job');
select pg_temp.same('nor count it', pg_temp.try(format('select public.inventory_count(%L, ''bar'', ''[]'')', pg_temp.v())), 'This stock is for another job');
select pg_temp.same('a drink cannot be typed in', pg_temp.try('update public.stock_levels set here = 999'), 'permission denied for table stock_levels');
select pg_temp.same('nor a line taken out', pg_temp.try('delete from public.stock_lines'), 'permission denied for table stock_lines');
select pg_temp.same('stock_move is nobody''s', pg_temp.try(format('select private.stock_move(%L, %L, ''store'', ''received'', 5)', pg_temp.v(), pg_temp.item('Gin'))), 'permission denied for function stock_move');
select pg_temp.be('a2');
select pg_temp.same('front desk sees no stock', pg_temp.try(format('select * from public.inventory_list(%L, ''store'')', pg_temp.v())), 'This stock is for another job');
select pg_temp.same('nor its rows', (select count(*)::text from public.stock_items), '0');
select pg_temp.be('a5');
select pg_temp.same('a supervisor sees the store', (select count(*)::text from public.inventory_list(pg_temp.v(), 'store')), '2');
select set_config('test.gin', pg_temp.item('Gin')::text, true), set_config('test.water', pg_temp.item('Water')::text, true);
select pg_temp.same('and changes nothing', pg_temp.try(format('select public.inventory_waste(%L, ''store'', %L, 1, ''broken'')', pg_temp.v(), current_setting('test.gin'))), 'This stock is for another job');
select pg_temp.be('a9');
select pg_temp.same('another hotel sees none', pg_temp.try(format('select * from public.inventory_list(%L, ''store'')', pg_temp.v())), 'This stock is for another job');
select pg_temp.same('nor the lists', pg_temp.try(format('select public.inventory_asks(%L)', pg_temp.v())), 'This stock is for another job');

-- ===== 3. Ask, give, arrived =================================================
select pg_temp.be('a4');
select pg_temp.same('the bar cannot receive for the store', pg_temp.try(format('select public.inventory_receive(%L, %L, null, 28, null, null)', pg_temp.v(), current_setting('test.gin'))), 'This stock is for another job');
create function pg_temp.lines(gin integer, water integer) returns text language sql as $$
  select format('[{"item_id":"%s","amount":%s},{"item_id":"%s","amount":%s}]',
                current_setting('test.gin'), gin, current_setting('test.water'), water) $$;
select pg_temp.same('asking for part of a bottle', pg_temp.try(format('select public.inventory_ask(%L, ''bar'', %L)', pg_temp.v(), pg_temp.lines(30, 5))), 'bad_item');
select pg_temp.same('asking for none', pg_temp.try(format('select public.inventory_ask(%L, ''bar'', %L)', pg_temp.v(), pg_temp.lines(0, 5))), 'bad_lines');
select set_config('test.ask', public.inventory_ask(pg_temp.v(), 'bar', pg_temp.lines(112, 50)::jsonb)::text, true);
select pg_temp.same('a second tap', pg_temp.try(format('select public.inventory_ask(%L, ''bar'', %L)', pg_temp.v(), pg_temp.lines(112, 50))), 'just_asked');
select pg_temp.later();
select pg_temp.same('a second list while one waits', pg_temp.try(format('select public.inventory_ask(%L, ''bar'', %L)', pg_temp.v(), pg_temp.lines(28, 5))), 'still_waiting');
select pg_temp.same('nothing arrives before it is given', pg_temp.try(format('select public.inventory_arrived(%L, %L, %L)', pg_temp.v(), current_setting('test.ask'), pg_temp.lines(112, 50))), 'bad_ask');
select pg_temp.same('asking moved nothing', (select count(*)::text from public.inventory_list(pg_temp.v(), 'bar')), '0');
select pg_temp.be('a3');
select pg_temp.same('more than the store has', pg_temp.try(format('select public.inventory_give(%L, %L, %L)', pg_temp.v(), current_setting('test.ask'), pg_temp.lines(112, 101))), 'not_enough');
select pg_temp.same('and none of it left the store', pg_temp.row('store', 'Gin'), '280/280/0/280/0/0');
select pg_temp.same('gives part', pg_temp.try(format('select public.inventory_give(%L, %L, %L)', pg_temp.v(), current_setting('test.ask'), pg_temp.lines(112, 40))), 'ok');
select pg_temp.same('gives it twice', pg_temp.try(format('select public.inventory_give(%L, %L, %L)', pg_temp.v(), current_setting('test.ask'), pg_temp.lines(112, 40))), 'already_given');
select pg_temp.same('the store went down', pg_temp.row('store', 'Water'), '60/100/0/100/40/0');
select pg_temp.be('a4');
select pg_temp.same('more arrives than was given', pg_temp.try(format('select public.inventory_arrived(%L, %L, %L)', pg_temp.v(), current_setting('test.ask'), pg_temp.lines(112, 41))), 'more_than_given');
select pg_temp.same('a drink left without an answer', pg_temp.try(format('select public.inventory_arrived(%L, %L, ''[{"item_id":"%s","amount":112}]'')', pg_temp.v(), current_setting('test.ask'), current_setting('test.gin'))), 'bad_lines');
select pg_temp.same('two waters short', public.inventory_arrived(pg_temp.v(), current_setting('test.ask')::uuid, pg_temp.lines(112, 38)::jsonb)::text, '2');
select pg_temp.same('it arrives twice', pg_temp.try(format('select public.inventory_arrived(%L, %L, %L)', pg_temp.v(), current_setting('test.ask'), pg_temp.lines(112, 38))), 'already_arrived');
select pg_temp.same('the bar has it', pg_temp.row('bar', 'Water') || ' ' || pg_temp.row('bar', 'Gin'), '38/38/0/38/0/0 112/112/0/112/0/0');
select pg_temp.same('all three numbers and both names are kept', (select concat_ws('/', i ->> 'asked', i ->> 'given', i ->> 'arrived', a ->> 'asked_by', a ->> 'given_by', a ->> 'state')
  from jsonb_array_elements(public.inventory_asks(pg_temp.v())) a, jsonb_array_elements(a -> 'items') i where i ->> 'name' = 'Water'), '50/40/38/Tunde/Ada/arrived');
select pg_temp.same('only this hotel''s lists', jsonb_array_length(public.inventory_asks(pg_temp.v()))::text, '1');
select pg_temp.be('a3');
select pg_temp.same('gives without being asked', pg_temp.try(format('select public.inventory_give(%L, null, %L)', pg_temp.v(), pg_temp.lines(0, 10))), 'ok');
select pg_temp.same('and a second tap of it', pg_temp.try(format('select public.inventory_give(%L, null, %L)', pg_temp.v(), pg_temp.lines(0, 10))), 'just_given');

-- ===== 4. A sale takes it off, and undoing the sale puts it back =============
select pg_temp.be('a4');
select pg_temp.same('the bar cannot link the menu', pg_temp.try(format('select public.inventory_link(%L, ''00000000-0000-4000-8000-0000000053d1'', %L, ''pour'')', pg_temp.v(), current_setting('test.gin'))), 'Only admin access can do this');
select pg_temp.be('a1');
select public.inventory_link(pg_temp.v(), '00000000-0000-4000-8000-0000000053d1', current_setting('test.gin')::uuid, 'pour');
select public.inventory_link(pg_temp.v(), '00000000-0000-4000-8000-0000000053d2', current_setting('test.gin')::uuid, 'bottle');
select pg_temp.same('a kitchen dish is not stock', pg_temp.try(format('select public.inventory_link(%L, ''00000000-0000-4000-8000-0000000053d3'', %L, ''pour'')', pg_temp.v(), current_setting('test.gin'))), 'bad_item');
select pg_temp.same('another hotel''s dish', pg_temp.try(format('select public.inventory_link(%L, ''00000000-0000-4000-8000-0000000053d5'', %L, ''pour'')', pg_temp.v(), current_setting('test.gin'))), 'bad_item');
select pg_temp.same('another hotel''s stock', pg_temp.try(format('select public.inventory_link(%L, ''00000000-0000-4000-8000-0000000053d1'', %L, ''pour'')', pg_temp.v(), current_setting('test.theirs'))), 'bad_item');
select pg_temp.be('a2');
select set_config('test.s', (select stay_id from public.check_in(pg_temp.v(),
  (select id from public.rooms where venue_id = pg_temp.v() and number = '801'), 'Obi Test'))::text, true);
select public.add_charges(current_setting('test.s')::uuid, '[
  {"what":"3 × Gin shot","area":"bar","amount_minor":600000,"dish":"00000000-0000-4000-8000-0000000053d1","qty":3},
  {"what":"Gin bottle","area":"bar","amount_minor":4000000,"dish":"00000000-0000-4000-8000-0000000053d2","qty":1},
  {"what":"Laundry","area":"laundry","amount_minor":100000}]');
select pg_temp.same('another hotel''s dish on a bill', pg_temp.try(format($q$select public.add_charges(%L, '[{"what":"X","area":"bar","amount_minor":5,"dish":"00000000-0000-4000-8000-0000000053d5","qty":1}]')$q$, current_setting('test.s'))), 'bad_items');
select pg_temp.be('a4');
select pg_temp.same('3 shots and a bottle came off', pg_temp.row('bar', 'Gin'), '81/112/0/112/31/0');
-- The bar's own order, from the menu, with a price: served, so sold.
select public.phone_order(current_setting('test.s')::uuid, 'bar', '[{"dish":"00000000-0000-4000-8000-0000000053d1","qty":2}]');
reset role;
select set_config('test.req', (select id::text from public.concierge_requests where stay_id = current_setting('test.s')::uuid and done_at is null), true);
set local role authenticated;
select public.request_served(current_setting('test.req')::uuid, null);
select pg_temp.same('a served order came off', pg_temp.row('bar', 'Gin'), '79/112/0/112/33/0');
-- Off the bill, after the link was changed: what was taken comes back, no more.
select pg_temp.be('a1');
select public.inventory_link(pg_temp.v(), '00000000-0000-4000-8000-0000000053d2', current_setting('test.gin')::uuid, 'pour');
reset role;
update public.stay_charges set archived_at = now() where venue_id = pg_temp.v() and what = 'Gin bottle';
select pg_temp.be('a4');
select pg_temp.same('a sale taken off the bill', pg_temp.row('bar', 'Gin'), '107/112/0/112/5/0');
update public.stay_charges set archived_at = null where venue_id = pg_temp.v() and what = 'Gin bottle';
select pg_temp.same('and put back on it', pg_temp.row('bar', 'Gin'), '79/112/0/112/33/0');
set local role authenticated;

-- ===== 5. Waste and a count ==================================================
select pg_temp.same('waste needs a reason', pg_temp.try(format('select public.inventory_waste(%L, ''bar'', %L, 2, ''lost'')', pg_temp.v(), current_setting('test.gin'))), 'bad_reason');
select public.inventory_waste(pg_temp.v(), 'bar', current_setting('test.gin')::uuid, 2, 'spilled');
select pg_temp.same('a second tap', pg_temp.try(format('select public.inventory_waste(%L, ''bar'', %L, 2, ''spilled'')', pg_temp.v(), current_setting('test.gin'))), 'just_wasted');
select pg_temp.same('more than there is', pg_temp.try(format('select public.inventory_waste(%L, ''bar'', %L, 78, ''spilled'')', pg_temp.v(), current_setting('test.gin'))), 'not_enough');
select pg_temp.same('sold and wasted are two numbers', pg_temp.row('bar', 'Gin'), '77/112/0/112/33/2');
select pg_temp.same('a count of an old number', pg_temp.try(format('select public.inventory_count(%L, ''bar'', ''[{"item_id":"%s","seen":79,"counted":75}]'')', pg_temp.v(), current_setting('test.gin'))), 'moved');
select pg_temp.same('one drink is not as it should be', public.inventory_count(pg_temp.v(), 'bar', format('[{"item_id":"%s","seen":77,"counted":70},{"item_id":"%s","seen":38,"counted":38}]', current_setting('test.gin'), current_setting('test.water'))::jsonb)::text, '1');
select pg_temp.same('a new sum starts at the count', pg_temp.row('bar', 'Gin'), '70/112/70/0/0/0');
select pg_temp.same('the gap and the name are kept', (select gap || ' ' || counted_by from public.inventory_list(pg_temp.v(), 'bar') where name = 'Gin'), '-7 Tunde');
select pg_temp.same('a minus count', pg_temp.try(format('select public.inventory_count(%L, ''bar'', ''[{"item_id":"%s","seen":70,"counted":-1}]'')', pg_temp.v(), current_setting('test.gin'))), 'bad_lines');
select pg_temp.same('the usual level is admin''s', pg_temp.try(format('select public.inventory_usual(%L, ''bar'', %L, 140)', pg_temp.v(), current_setting('test.gin'))), 'Only admin access can do this');
select pg_temp.be('a1');
select public.inventory_usual(pg_temp.v(), 'bar', current_setting('test.gin')::uuid, 140);
select pg_temp.same('admin sets it', pg_temp.row('bar', 'Gin'), '70/140/70/0/0/0');

-- ===== 6. A sale is never refused for stock ==================================
select pg_temp.be('a2');
select public.add_charges(current_setting('test.s')::uuid, '[{"what":"20 × Gin shot","area":"bar","amount_minor":4000000,"dish":"00000000-0000-4000-8000-0000000053d1","qty":20},
  {"what":"20 x Gin shot","area":"bar","amount_minor":4000000,"dish":"00000000-0000-4000-8000-0000000053d1","qty":20},
  {"what":"20 gin shots","area":"bar","amount_minor":4000000,"dish":"00000000-0000-4000-8000-0000000053d1","qty":20},
  {"what":"20 more shots","area":"bar","amount_minor":4000000,"dish":"00000000-0000-4000-8000-0000000053d1","qty":20}]');
select pg_temp.be('a4');
select pg_temp.same('it goes under 0 and a count puts it right', pg_temp.row('bar', 'Gin'), '-10/140/70/0/80/0');
select public.inventory_count(pg_temp.v(), 'bar', format('[{"item_id":"%s","seen":-10,"counted":4}]', current_setting('test.gin'))::jsonb);
select pg_temp.same('counted from under 0', pg_temp.row('bar', 'Gin'), '4/140/4/0/0/0');

-- ===== 7. Every number is the sum of its lines ================================
reset role;
do $$ begin
  if exists (select 1 from public.stock_levels l where l.here is distinct from
      (select sum(change) from public.stock_lines s where s.item_id = l.item_id and s.place = l.place)) then
    raise exception 'FAIL: a number is not the sum of its lines';
  end if;
end $$;
rollback;
\echo 'PASS: stock: received, asked, given, arrived, sold, undone, wasted and counted'
