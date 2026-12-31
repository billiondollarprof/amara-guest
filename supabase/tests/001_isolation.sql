-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 001_isolation.sql: hotel A can never reach hotel B, on every table.
--
-- The check walks every table in public by itself, so a new table is
-- covered the day it is made. For each table:
--   1. hotel B must have at least one row in it (seed it below, or this
--      fails, so the check can never pass by having nothing to look at);
--   2. hotel A's owner sees none of hotel B's rows;
--   3. hotel A's owner changes none of hotel B's rows.
--
-- Everything is rolled back at the end. The people are made up.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

-- ===== Setup: two hotels, each with its owner ================================
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.venue_a', public.create_venue('Hotel A')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.venue_b', public.create_venue('Hotel B')::text, true);
reset role;

-- Seed rows for hotel B in later tables here, as each table is added.
insert into public.rooms (venue_id, number) values (current_setting('test.venue_b')::uuid, '101');
insert into public.guests (venue_id, name, phone) values (current_setting('test.venue_b')::uuid, 'Guest B', '+2348030000002');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 1 from public.guests g join public.rooms r on r.venue_id = g.venue_id
where g.venue_id = current_setting('test.venue_b')::uuid;
insert into public.dishes (venue_id, section, name, price_minor) values (current_setting('test.venue_b')::uuid, 'Mains', 'Dish B', 500000);
insert into public.room_types (venue_id, name, price_minor) values (current_setting('test.venue_b')::uuid, 'Suite B', 9000000);
insert into public.payments (venue_id, stay_id, amount_minor, method)
select venue_id, id, 500000, 'cash' from public.stays where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.venue_b')::uuid;
insert into public.service_requests (venue_id, service) values (current_setting('test.venue_b')::uuid, 'hotel_website');
insert into public.opinions (venue_id, room_id, stay_id, mood, note)
select venue_id, room_id, id, 4, 'B note' from public.stays where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.venue_b')::uuid;
insert into public.venue_photos (venue_id, object_key, title, state)
values (current_setting('test.venue_b')::uuid, 'venues/b/test', 'B pool', 'ready');
insert into public.venue_invites (venue_id, email, role)
values (current_setting('test.venue_b')::uuid, 'invited-b@test.amara', 'front_desk');
insert into public.bookings (venue_id, room_id, guest_name, arrives_on, leaves_on)
select venue_id, id, 'Booked B', current_date + 40, current_date + 42
from public.rooms where venue_id = current_setting('test.venue_b')::uuid;
insert into public.venue_hook_keys (venue_id, key_hash, key_hint)
values (current_setting('test.venue_b')::uuid, repeat('b', 64), 'bbbb');
insert into public.hook_events (venue_id, event, external_ref, result)
values (current_setting('test.venue_b')::uuid, 'booking', 'RES-B', 'ok');
insert into public.concierge_requests (venue_id, room_id, stay_id, kind)
select venue_id, room_id, id, 'towels' from public.stays where venue_id = current_setting('test.venue_b')::uuid;
insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor)
select venue_id, id, 'Dinner B', 'kitchen', 1500000 from public.stays where venue_id = current_setting('test.venue_b')::uuid;
insert into public.refunds (venue_id, booking_id, amount_minor, method)
select venue_id, id, 500000, 'cash' from public.bookings where venue_id = current_setting('test.venue_b')::uuid;
insert into public.saved_once (key, by_user, venue_id, action, saved_at)
select gen_random_uuid(), user_id, venue_id, 'count', now() from public.venue_members
where venue_id = current_setting('test.venue_b')::uuid limit 1;
insert into public.stock_items (venue_id, name, kind, sells, unit, pack_size, pack)
values (current_setting('test.venue_b')::uuid, 'Beer B', 'plain', 'bottle', 'bottle', 1, 'bottle');
insert into public.stock_levels (venue_id, item_id, place, here)
select venue_id, id, 'store', 5 from public.stock_items where venue_id = current_setting('test.venue_b')::uuid;
insert into public.stock_lines (venue_id, item_id, place, why, was, change)
select venue_id, id, 'store', 'received', 0, 5 from public.stock_items where venue_id = current_setting('test.venue_b')::uuid;
insert into public.stock_asks (venue_id, place, asked_at) values (current_setting('test.venue_b')::uuid, 'bar', now());
insert into public.stock_ask_items (ask_id, venue_id, item_id, asked)
select a.id, a.venue_id, i.id, 2 from public.stock_asks a join public.stock_items i on i.venue_id = a.venue_id
where a.venue_id = current_setting('test.venue_b')::uuid;
insert into public.stock_dishes (dish_id, venue_id, item_id, takes)
select d.id, d.venue_id, i.id, 1 from public.dishes d join public.stock_items i on i.venue_id = d.venue_id
where d.venue_id = current_setting('test.venue_b')::uuid;

-- ===== The check, on every table =============================================
do $$
declare
  t        record;
  col      text;
  venue_b  uuid := current_setting('test.venue_b')::uuid;
  seen     bigint;
  changed  bigint;
begin
  for t in select tablename from pg_tables where schemaname = 'public' order by tablename loop
    col := case when t.tablename = 'venues' then 'id' else 'venue_id' end;

    -- 1. Hotel B has rows here (as the database owner, who sees everything).
    execute format('select count(*) from public.%I where %I = $1', t.tablename, col)
      into seen using venue_b;
    if seen = 0 then
      raise exception 'FAIL: no hotel B rows seeded in %, so isolation is untested', t.tablename;
    end if;

    -- 2 and 3. As hotel A's owner.
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);

    begin
      execute format('select count(*) from public.%I where %I = $1', t.tablename, col)
        into seen using venue_b;
    exception when insufficient_privilege then
      seen := 0;
    end;
    if seen <> 0 then
      raise exception 'FAIL: hotel A can see % rows of hotel B in %', seen, t.tablename;
    end if;

    begin
      execute format('update public.%I set %I = %I where %I = $1', t.tablename, col, col, col)
        using venue_b;
      get diagnostics changed = row_count;
    exception when insufficient_privilege then
      changed := 0;
    end;
    if changed <> 0 then
      raise exception 'FAIL: hotel A changed % rows of hotel B in %', changed, t.tablename;
    end if;

    begin
      execute format('delete from public.%I where %I = $1', t.tablename, col) using venue_b;
      get diagnostics changed = row_count;
    exception when insufficient_privilege then
      changed := 0;
    end;
    if changed <> 0 then
      raise exception 'FAIL: hotel A deleted % rows of hotel B in %', changed, t.tablename;
    end if;

    perform set_config('role', 'postgres', true);
    raise notice 'PASS: % keeps hotel B away from hotel A', t.tablename;
  end loop;
end $$;
\echo 'PASS: every table keeps hotel A and hotel B apart'

rollback;
