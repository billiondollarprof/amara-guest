-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 054_save_once.sql: a save that waited for the network (20261231140000): done
-- once however many times it is sent, by the person's own rights, and a count
-- judged by what should have been there when it was made. Made up; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000054a1', 'admin-o@test.amara'),
  ('00000000-0000-0000-0000-0000000054a2', 'desk-o@test.amara'),
  ('00000000-0000-0000-0000-0000000054a4', 'bar-o@test.amara'),
  ('00000000-0000-0000-0000-0000000054a5', 'bar2-o@test.amara'),
  ('00000000-0000-0000-0000-0000000054a9', 'admin-p@test.amara');
create function pg_temp.be(p text) returns void language sql as $$
  select set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-0000000054' || p || '"}', true); $$;
create function pg_temp.v() returns uuid language sql as $$ select current_setting('test.v')::uuid $$;
create function pg_temp.same(p_what text, p_got text, p_want text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception 'FAIL: % (got %, wanted %)', p_what, p_got, p_want;
  end if;
end; $$;
-- One save, by its key's last two letters: true, false, or what it was told.
create function pg_temp.save(p_key text, p_action text, p_args text, p_waited integer,
                             p_venue uuid default null) returns text language plpgsql as $$
begin
  return public.save_once(coalesce(p_venue, pg_temp.v()),
    ('00000000-0000-4000-8000-0000000054' || p_key)::uuid, p_action, p_args::jsonb, p_waited)::text;
exception when others then return sqlerrm; end; $$;
create function pg_temp.count(p_key text, p_seen integer, p_counted integer, p_waited integer)
returns text language sql as $$
  select pg_temp.save(p_key, 'count', format(
    '{"place":"bar","lines":[{"item_id":"%s","seen":%s,"counted":%s}]}',
    current_setting('test.beer'), p_seen, p_counted), p_waited); $$;
create function pg_temp.here() returns text language sql as $$
  select concat_ws('/', here, sold, gap) from public.inventory_list(pg_temp.v(), 'bar')
  where name = 'Beer'; $$;
-- Everything so far happened this many minutes earlier.
create function pg_temp.pass(p_minutes integer) returns void language sql security definer as $$
  update public.stock_lines set at = at - make_interval(mins => p_minutes),
    done_at = done_at - make_interval(mins => p_minutes);
  update public.stock_asks set asked_at = asked_at - make_interval(mins => p_minutes); $$;
-- Somebody sells some, with a good network, now.
create function pg_temp.sell(p_n integer) returns void language sql security definer as $$
  select private.stock_move(pg_temp.v(), current_setting('test.beer')::uuid, 'bar', 'sold', -p_n); $$;

set local role authenticated;
select pg_temp.be('a9');
select set_config('test.other', public.create_venue('Hotel P')::text, true);
select pg_temp.be('a1');
select set_config('test.v', public.create_venue('Hotel O')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role, full_name) values
  (pg_temp.v(), '00000000-0000-0000-0000-0000000054a2', 'front_desk', 'Desk'),
  (pg_temp.v(), '00000000-0000-0000-0000-0000000054a4', 'bar', 'Tunde'),
  (pg_temp.v(), '00000000-0000-0000-0000-0000000054a5', 'bar', 'Bola');
set local role authenticated;

-- ===== 1. A delivery that waited, sent three times, comes in once ============
select set_config('test.new', '{"item_id":null,"fresh":{"name":"Beer","kind":"plain","sells":"bottle",
  "unit":"bottle","pack_size":1,"pack":"bottle"},"amount":60,"case_word":"crate","case_size":12}', true);
select pg_temp.same('a new drink that waited', pg_temp.save('01', 'receive', current_setting('test.new'), 600), 'true');
select pg_temp.same('sent again', pg_temp.save('01', 'receive', current_setting('test.new'), 660), 'false');
select pg_temp.same('and again', pg_temp.save('01', 'receive', current_setting('test.new'), 720), 'false');
select set_config('test.beer', (select id from public.inventory_list(pg_temp.v(), 'store') where name = 'Beer')::text, true);
select pg_temp.same('it is in once', (select here from public.inventory_list(pg_temp.v(), 'store'))::text, '60');
select pg_temp.same('a wrong amount is refused', pg_temp.save('02', 'receive', format('{"item_id":"%s","fresh":null,"amount":0,"case_word":null,"case_size":null}', current_setting('test.beer')), 5), 'bad_amount');
select pg_temp.same('and its key can be used again', pg_temp.save('02', 'receive', format('{"item_id":"%s","fresh":null,"amount":5,"case_word":null,"case_size":null}', current_setting('test.beer')), 5), 'true');

-- ===== 2. Counted at the bar with no network, while others sell ===============
reset role;
select private.stock_move(pg_temp.v(), current_setting('test.beer')::uuid, 'bar', 'arrived', 24);
select pg_temp.pass(120);
select pg_temp.sell(4);
select pg_temp.pass(60);
set local role authenticated;
select pg_temp.be('a4');
-- An hour ago 4 were sold. 30 minutes ago he saw 20 and counted 18. Then 3 more.
reset role;
select pg_temp.sell(3);
set local role authenticated;
select pg_temp.same('before it comes in', pg_temp.here(), '17/7');
select pg_temp.same('his count comes in', pg_temp.count('11', 20, 18, 1800), 'true');
select pg_temp.same('2 are missing, and what was sold after is not', pg_temp.here(), '15/0/-2');
select pg_temp.same('sent again', pg_temp.count('11', 20, 18, 1830), 'false');
select pg_temp.same('nothing moves', pg_temp.here(), '15/0/-2');
select pg_temp.same('when it was counted, not when it came in',
  (select extract(epoch from now() - counted_at)::integer::text from public.inventory_list(pg_temp.v(), 'bar')), '1800');
select pg_temp.same('a count older than that one', pg_temp.count('12', 20, 19, 2400), 'moved');
select pg_temp.same('he saw an old number', pg_temp.count('13', 20, 11, 60), 'moved');
select pg_temp.same('a refused count changes nothing', pg_temp.here(), '15/0/-2');
select pg_temp.same('he saw an old number, but what is there is right', pg_temp.count('14', 18, 15, 0), 'true');
select pg_temp.same('no gap', pg_temp.here(), '15/0/0');
select pg_temp.be('a1');
select pg_temp.same('the log says how long it waited', (select string_agg(extract(epoch from at - saved_at)::integer::text, ',' order by id)
  from public.activity_list(pg_temp.v()) where action = 'stock_counted'), '1800');

-- ===== 3. Only what the person could do, in their own hotel ==================
select pg_temp.be('a2');
select pg_temp.same('front desk counts nothing', pg_temp.count('21', 15, 1, 5), 'This stock is for another job');
select pg_temp.same('and their list goes nowhere', pg_temp.save('22', 'ask', format('{"place":"bar","lines":[{"item_id":"%s","amount":2}]}', current_setting('test.beer')), 5), 'This stock is for another job');
select pg_temp.be('a9');
select pg_temp.same('another hotel', pg_temp.count('23', 15, 1, 5), 'This is for another job');
select pg_temp.same('or through their own', pg_temp.save('24', 'count', format('{"place":"bar","lines":[{"item_id":"%s","seen":15,"counted":1}]}', current_setting('test.beer')), 5, current_setting('test.other')::uuid), 'bad_item');
select pg_temp.be('a4');
select pg_temp.same('nothing else goes through this door', pg_temp.save('25', 'usual', '{}', 5), 'bad_save');
select pg_temp.same('nor nothing at all', pg_temp.save('26', null, '{}', 5), 'bad_save');
select pg_temp.same('from tomorrow', pg_temp.count('27', 15, 1, -5), 'bad_save');
select pg_temp.same('over a week old', pg_temp.count('28', 15, 1, 604801), 'too_old');
select pg_temp.same('a list for the store', pg_temp.save('31', 'ask', format('{"place":"bar","lines":[{"item_id":"%s","amount":2}]}', current_setting('test.beer')), 90), 'true');
select pg_temp.same('sent again', pg_temp.save('31', 'ask', format('{"place":"bar","lines":[{"item_id":"%s","amount":2}]}', current_setting('test.beer')), 95), 'false');
-- The same key from another person is another save.
select pg_temp.be('a5');
select pg_temp.same('a colleague''s key is their own', pg_temp.count('11', 15, 15, 0), 'true');
-- The browser cannot say when a thing happened, or read the keys.
do $$ begin
  begin
    perform 1 from public.saved_once;
    raise exception 'FAIL: the keys can be read';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.same('what comes after it is dated now', (select nullif(current_setting('amara.saved_at', true), '')), null);

reset role;
do $$ begin
  if exists (select 1 from public.stock_levels l where l.here is distinct from
      (select sum(change) from public.stock_lines s where s.item_id = l.item_id and s.place = l.place)) then
    raise exception 'FAIL: a number is not the sum of its lines';
  end if;
end $$;
rollback;
\echo 'PASS: saves that waited: once each, own rights only, counts judged by their own time'
