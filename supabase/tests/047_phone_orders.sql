-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 047_phone_orders.sql: a guest orders from their phone with the stay's code
-- (20261229090000_phone_orders). Only the Worker opens it; the code reaches
-- its own stay's room and requests and nobody else's; the TV and the phone
-- are one order book; nothing after check out, nothing for the next guest;
-- no name, phone or bill leaves; a restaurant's screen orders nothing.
-- Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000047a1', 'admin-p@test.amara'),
  ('00000000-0000-0000-0000-0000000047b1', 'admin-q@test.amara'),
  ('00000000-0000-0000-0000-0000000047c1', 'admin-r@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000047a1"}';
select set_config('test.p', public.create_venue('Hotel P')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000047b1"}';
select set_config('test.q', public.create_venue('Hotel Q')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000047c1"}';
select set_config('test.r', public.create_venue('Restaurant R')::text, true);
reset role;
update public.venues set kind = 'restaurant' where id = current_setting('test.r')::uuid;
insert into public.rooms (venue_id, number) values
  (current_setting('test.p')::uuid, '901'), (current_setting('test.p')::uuid, '902'),
  (current_setting('test.p')::uuid, '903'), (current_setting('test.q')::uuid, '901'),
  (current_setting('test.r')::uuid, 'T1');
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
select repeat(case number when '901' then 'f1' when '902' then 'f2' else 'f3' end, 32),
       venue_id, id, now() from public.rooms where venue_id = current_setting('test.p')::uuid;
-- Ola is in 901, Bim in 902, both at Hotel P; 903 is empty; Zed is at Hotel Q.
insert into public.guests (venue_id, name, phone) values
  (current_setting('test.p')::uuid, 'Ola Secret', '+2348030000471'),
  (current_setting('test.p')::uuid, 'Bim Secret', '+2348030000472'),
  (current_setting('test.q')::uuid, 'Zed Secret', '+2348030000473');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 1 from public.guests g join public.rooms r
  on r.venue_id = g.venue_id
 and r.number = case when g.name like 'Bim%' then '902' else '901' end
where g.name like '% Secret' and g.venue_id in
  (current_setting('test.p')::uuid, current_setting('test.q')::uuid);
select set_config('test.' || lower(split_part(g.name, ' ', 1)), s.opinion_code, true)
from public.stays s join public.guests g on g.id = s.guest_id
where s.venue_id in (current_setting('test.p')::uuid, current_setting('test.q')::uuid);
select set_config('test.screen', opinion_code, true) from public.rooms
where venue_id = current_setting('test.r')::uuid;
insert into public.dishes (venue_id, section, name, price_minor, department, sold_out) values
  (current_setting('test.p')::uuid, 'Mains', 'Jollof P', 450000, 'kitchen', false),
  (current_setting('test.p')::uuid, 'Mains', 'Gone P', 450000, 'kitchen', true),
  (current_setting('test.p')::uuid, 'Cocktails', 'Chapman P', 250000, 'bar', false),
  (current_setting('test.q')::uuid, 'Mains', 'Jollof Q', 450000, 'kitchen', false);
select set_config('test.d' || md5(name), id::text, true) from public.dishes
where venue_id in (current_setting('test.p')::uuid, current_setting('test.q')::uuid);
create function pg_temp.items(n text, q int) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('dish', current_setting('test.d' || md5(n)), 'qty', q)) $$;
create function pg_temp.say(what text, got text, want text) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, not %', what, got, want; end if;
end $$;
create function pg_temp.asked_in(n text) returns text language sql as $$
  select coalesce(string_agg(q.kind, ',' order by q.kind), 'none') from public.concierge_requests q
  join public.rooms r on r.id = q.room_id
  where r.number = n and r.venue_id = current_setting('test.p')::uuid $$;
grant execute on function pg_temp.items(text, int), pg_temp.say(text, text, text) to service_role;

-- ===== 1. Only the Worker; nobody calls the shared rules by a room's id =======
do $$
declare f text;
begin
  foreach f in array array['public.guest_concierge(text)', 'private.guest_concierge(text)',
    'public.guest_ask(text,text,text)', 'private.guest_ask(text,text,text)',
    'public.guest_order(text,jsonb)', 'private.guest_order(text,jsonb)'] loop
    if has_function_privilege('authenticated', f, 'execute')
       or has_function_privilege('anon', f, 'execute') then
      raise exception 'FAIL 1: staff or the public can run %', f;
    end if;
    if not has_function_privilege('service_role', f, 'execute') then
      raise exception 'FAIL 1: the Worker cannot run %', f;
    end if;
  end loop;
  foreach f in array array['private.room_offer(uuid,uuid)',
    'private.room_ask(uuid,uuid,text,text)', 'private.room_order(uuid,uuid,jsonb)'] loop
    if has_function_privilege('authenticated', f, 'execute')
       or has_function_privilege('anon', f, 'execute')
       or has_function_privilege('service_role', f, 'execute') then
      raise exception 'FAIL 1: % is open to somebody', f;
    end if;
  end loop;
end $$;
\echo 'PASS 1: only the Worker opens the phone, and never by a room id'

-- ===== 2. What the phone is told ==============================================
set local role service_role;
do $$
declare v jsonb := public.guest_concierge(current_setting('test.ola'));
begin
  perform pg_temp.say('2 keys', (select string_agg(k, ',' order by k) from jsonb_object_keys(v) k),
    'asks,currency,departments,guest,kind,menu,off,room,venue');
  perform pg_temp.say('2 place', (v ->> 'venue') || ' ' || (v ->> 'room') || ' ' || (v ->> 'guest'),
    'Hotel P 901 true');
  perform pg_temp.say('2 menu', (select string_agg(m ->> 'name', ',' order by m ->> 'name')
    from jsonb_array_elements(v -> 'menu') m), 'Chapman P,Jollof P');
  if v::text ~* 'secret|234803' then raise exception 'FAIL 2: a guest''s details left: %', v; end if;
  if public.guest_concierge(repeat('0', 32)) is not null
     or public.guest_concierge(null) is not null
     or public.guest_concierge(current_setting('test.screen')) is not null then
    raise exception 'FAIL 2: a wrong code, or a restaurant''s screen, opened a Concierge';
  end if;
  perform pg_temp.say('2 ask', public.guest_ask(repeat('0', 32), 'towels', null), 'unknown');
  perform pg_temp.say('2 null', public.guest_ask(null, 'towels', null), 'unknown');
  perform pg_temp.say('2 order', public.guest_order(repeat('0', 32), pg_temp.items('Jollof P', 1)), 'unknown');
  perform pg_temp.say('2 screen', public.guest_order(current_setting('test.screen'), pg_temp.items('Jollof P', 1)), 'unknown');
end $$;
\echo 'PASS 2: the menu and the room, no name or phone, and nothing for a wrong code'

-- ===== 3. Asking and ordering, one book with the TV ===========================
do $$
begin
  perform pg_temp.say('3 towels', public.guest_ask(current_setting('test.ola'), 'towels', null), 'ok');
  perform pg_temp.say('3 again', public.guest_ask(current_setting('test.ola'), 'towels', null), 'asked');
  perform pg_temp.say('3 tv too', public.tv_ask(repeat('f1', 32), 'towels', null), 'asked');
  perform pg_temp.say('3 bad kind', public.guest_ask(current_setting('test.ola'), 'gold', null), 'bad');
  perform pg_temp.say('3 bad time', public.guest_ask(current_setting('test.ola'), 'wake_up', '03:00'), 'bad');
  perform pg_temp.say('3 food', public.guest_order(current_setting('test.ola'), pg_temp.items('Jollof P', 2)), 'ok');
  perform pg_temp.say('3 food again', public.tv_order(repeat('f1', 32), pg_temp.items('Jollof P', 1)), 'asked');
  perform pg_temp.say('3 tv drink', public.tv_order(repeat('f1', 32), pg_temp.items('Chapman P', 1)), 'ok');
  perform pg_temp.say('3 phone sees', (select count(*)::text from jsonb_array_elements(
    public.guest_concierge(current_setting('test.ola')) -> 'asks')), '3');
  perform pg_temp.say('3 tv sees', (select count(*)::text from jsonb_array_elements(
    public.tv_concierge(repeat('f1', 32)) -> 'asks')), '3');
end $$;
reset role;
select pg_temp.say('3 room', pg_temp.asked_in('901'), 'bar_service,room_service,towels');
select pg_temp.say('3 items', (select items::text from public.concierge_requests
  where kind = 'room_service' and venue_id = current_setting('test.p')::uuid),
  jsonb_build_array(jsonb_build_object('dish', current_setting('test.d' || md5('Jollof P')),
    'qty', 2, 'name', 'Jollof P'))::text);
\echo 'PASS 3: an order from either is the same order, and each sees the other''s'

-- ===== 4. Never another room, stay or hotel ===================================
set local role service_role;
do $$
begin
  perform pg_temp.say('4 other guest', (public.guest_concierge(current_setting('test.bim')) -> 'asks')::text, '[]');
  perform pg_temp.say('4 other hotel', (public.guest_concierge(current_setting('test.zed')) -> 'asks')::text, '[]');
  perform pg_temp.say('4 their dish', public.guest_order(current_setting('test.bim'), pg_temp.items('Jollof Q', 1)), 'bad');
  perform pg_temp.say('4 sold out', public.guest_order(current_setting('test.bim'), pg_temp.items('Gone P', 1)), 'sold_out');
  perform pg_temp.say('4 too many', public.guest_order(current_setting('test.bim'), pg_temp.items('Jollof P', 21)), 'bad');
  perform pg_temp.say('4 none', public.guest_order(current_setting('test.bim'), null), 'bad');
end $$;
reset role;
select pg_temp.say('4 untouched', pg_temp.asked_in('902'), 'none');
-- Bim moves to 903: the order follows Bim, not the old room.
update public.stays set room_id = (select id from public.rooms
  where number = '903' and venue_id = current_setting('test.p')::uuid)
where opinion_code = current_setting('test.bim');
set local role service_role;
select pg_temp.say('4 moved', public.guest_order(current_setting('test.bim'), pg_temp.items('Jollof P', 1)), 'ok');
reset role;
select pg_temp.say('4 new room', pg_temp.asked_in('902') || ' ' || pg_temp.asked_in('903'), 'none room_service');
-- Switched off means off on the phone too.
update public.venues set concierge_off = array['laundry', 'bar_service'] where id = current_setting('test.p')::uuid;
set local role service_role;
select pg_temp.say('4 off', public.guest_ask(current_setting('test.bim'), 'laundry', null), 'off');
select pg_temp.say('4 bar off', public.guest_order(current_setting('test.bim'), pg_temp.items('Chapman P', 1)), 'off');
reset role;
\echo 'PASS 4: a code reaches its own stay, wherever that guest is, and nothing else'

-- ===== 5. The TV's codes ======================================================
set local role service_role;
do $$
begin
  perform pg_temp.say('5 beside', public.tv_concierge(repeat('f1', 32)) ->> 'code', current_setting('test.ola'));
  perform pg_temp.say('5 empty', public.tv_concierge(repeat('f2', 32)) ->> 'code', null);
  perform pg_temp.say('5 card', public.tv_show(repeat('f1', 32)) ->> 'opinionsCode', current_setting('test.ola'));
  perform pg_temp.say('5 not due', public.tv_show(repeat('f1', 32)) ->> 'opinionsDue', 'false');
  perform pg_temp.say('5 card empty', public.tv_show(repeat('f2', 32)) ->> 'opinionsCode', null);
  perform pg_temp.say('5 dropped', public.opinion_drop(current_setting('test.ola'), 5, null), 'ok');
  perform pg_temp.say('5 card gone', public.tv_show(repeat('f1', 32)) ->> 'opinionsCode', null);
  perform pg_temp.say('5 still beside', public.tv_concierge(repeat('f1', 32)) ->> 'code', current_setting('test.ola'));
end $$;
reset role;
\echo 'PASS 5: the code from check in; no more asking once answered; ordering goes on'

-- ===== 6. After check out, and the next guest =================================
update public.stays set checked_out_at = now() where opinion_code = current_setting('test.ola');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 2 from public.guests g join public.rooms r
  on r.venue_id = g.venue_id and r.number = '901'
where g.name = 'Ola Secret' and g.venue_id = current_setting('test.p')::uuid;
set local role service_role;
do $$
declare v_new text := public.tv_concierge(repeat('f1', 32)) ->> 'code';
begin
  perform pg_temp.say('6 ask', public.guest_ask(current_setting('test.ola'), 'pillows', null), 'no_guest');
  perform pg_temp.say('6 order', public.guest_order(current_setting('test.ola'), pg_temp.items('Jollof P', 1)), 'no_guest');
  if public.guest_concierge(current_setting('test.ola')) is not null then
    raise exception 'FAIL 6: the menu still opens after check out';
  end if;
  if public.opinion_where(current_setting('test.ola')) is null then
    raise exception 'FAIL 6: Private Opinions closed at check out';
  end if;
  if v_new is null or v_new = current_setting('test.ola') then
    raise exception 'FAIL 6: the next stay has no code of its own';
  end if;
  perform pg_temp.say('6 clean', (public.guest_concierge(v_new) -> 'asks')::text, '[]');
end $$;
reset role;
select pg_temp.say('6 room', pg_temp.asked_in('901'), 'bar_service,room_service,towels');
\echo 'PASS 6: the old code orders nothing after check out; opinions still open'

rollback;
