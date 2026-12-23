-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 044_bill_lists.sql: many things on a bill at once, and a discount with no
-- name (20261223090000). A list goes on whole or not at all; a double tap, a
-- bad line, 21 things, the kitchen, another hotel and a guest who has left
-- put nothing on. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000044a1', 'admin-m@test.amara'),
  ('00000000-0000-0000-0000-0000000044a2', 'desk-m@test.amara'),
  ('00000000-0000-0000-0000-0000000044a3', 'kitchen-m@test.amara'),
  ('00000000-0000-0000-0000-0000000044a9', 'admin-n@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000044a1"}';
select set_config('test.v', public.create_venue('Hotel M')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000044a9"}';
select set_config('test.g', public.create_venue('Hotel N')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000044a2', 'front_desk'),
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000044a3', 'kitchen');
insert into private.user_pins (user_id, pin_hash) values
  ('00000000-0000-0000-0000-0000000044a2', extensions.crypt('1470', extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-0000000044a3', extensions.crypt('1111', extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-0000000044a9', extensions.crypt('9999', extensions.gen_salt('bf')));
insert into public.room_types (venue_id, name, price_minor)
values (current_setting('test.v')::uuid, 'Deluxe', 5000000);
insert into public.rooms (venue_id, number, room_type_id)
select current_setting('test.v')::uuid, n,
  (select id from public.room_types where venue_id = current_setting('test.v')::uuid)
from unnest(array['801', '802']) n;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000044a2"}';
select set_config('test.s', (select stay_id from public.check_in(current_setting('test.v')::uuid,
  (select id from public.rooms where venue_id = current_setting('test.v')::uuid and number = '801'),
  'Ada Test'))::text, true);
select set_config('test.t', (select stay_id from public.check_in(current_setting('test.v')::uuid,
  (select id from public.rooms where venue_id = current_setting('test.v')::uuid and number = '802'),
  'Obi Test'))::text, true);
reset role;
update public.stays set expected_checkout = (checked_in_at at time zone 'Africa/Lagos')::date + 2
where venue_id = current_setting('test.v')::uuid;
-- Two nights at 50,000 and a charge of 12,000: 112,000 naira in all.
insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor)
values (current_setting('test.v')::uuid, current_setting('test.s')::uuid, 'Jollof rice', 'kitchen', 1200000);

create function pg_temp.owed() returns bigint language sql as $$
  select private.bill_owed(current_setting('test.s')::uuid) $$;

create function pg_temp.lines() returns bigint language sql as $$
  select count(*) from public.stay_charges where stay_id = current_setting('test.s')::uuid $$;

-- ===== 1. A list goes on, each line tidied, priced and logged ==================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000044a2"}';
do $$ begin
  if public.add_charges(current_setting('test.s')::uuid,
    '[{"what":"  Laundry   bag ","area":"laundry","amount_minor":800000},
      {"what":"Laundry bag","area":"laundry","amount_minor":800000},
      {"what":"Airport pickup","area":"other","amount_minor":2500000}]') <> 3 then
    raise exception 'FAIL 1: three things did not go on';
  end if;
end $$;
reset role;
do $$ begin
  if pg_temp.owed() <> 15300000 then raise exception 'FAIL 1: owed % after the list', pg_temp.owed(); end if;
  if (select count(*) from public.stay_charges where stay_id = current_setting('test.s')::uuid
        and what = 'Laundry bag' and added_by = '00000000-0000-0000-0000-0000000044a2') <> 2 then
    raise exception 'FAIL 1: the same thing twice on one list was not kept, tidied, in their name';
  end if;
  if (select count(*) from public.activity_log
      where venue_id = current_setting('test.v')::uuid and action = 'charge_added') <> 3 then
    raise exception 'FAIL 1: each thing was not logged';
  end if;
end $$;
\echo 'PASS 1: a list goes on whole, tidied, in their name, each line logged'

-- ===== 2. All or none ==========================================================
create function pg_temp.refused(who text, items jsonb, state text, why text)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
  begin
    perform public.add_charges(current_setting('test.s')::uuid, items);
    raise exception 'FAIL 2: %', why;
  exception when others then
    if sqlstate <> state then raise exception 'FAIL 2: % (got % %)', why, sqlstate, sqlerrm; end if;
  end;
end $$;
-- The list above was put on ten seconds ago.
update public.stay_charges set added_at = now() - interval '10 seconds'
where stay_id = current_setting('test.s')::uuid and area <> 'kitchen';
set local role authenticated;
do $$
declare
  desk constant text := '00000000-0000-0000-0000-0000000044a2';
  ok constant jsonb := '{"what":"Dry cleaning","area":"laundry","amount_minor":100}';
begin
  perform pg_temp.refused(desk, jsonb_build_array(ok, '{"what":"laundry BAG","area":"laundry","amount_minor":800000}'::jsonb), '23505', 'a repeat within 30 seconds went on');
  perform pg_temp.refused(desk, jsonb_build_array(ok, '{"what":"  ","area":"laundry","amount_minor":100}'::jsonb), '22023', 'a line with no name went on');
  perform pg_temp.refused(desk, jsonb_build_array(ok, jsonb_build_object('what', repeat('x', 61), 'area', 'bar', 'amount_minor', 5)), '22023', '61 letters went on');
  perform pg_temp.refused(desk, jsonb_build_array(ok, '{"what":"Spa","area":"spa","amount_minor":100}'::jsonb), '22023', 'an unknown place went on');
  perform pg_temp.refused(desk, jsonb_build_array(ok, '{"what":"Spa","area":"other","amount_minor":0}'::jsonb), '22023', 'a price of nothing went on');
  perform pg_temp.refused(desk, jsonb_build_array(ok, '{"what":"Spa","area":"other","amount_minor":-500}'::jsonb), '22023', 'a price below nothing went on');
  perform pg_temp.refused(desk, jsonb_build_array(ok, '{"what":"Spa","area":"other","amount_minor":1.5}'::jsonb), '22023', 'half a kobo went on');
  perform pg_temp.refused(desk, jsonb_build_array(ok, '{"what":"Spa","area":"other"}'::jsonb), '22023', 'a line with no price went on');
  perform pg_temp.refused(desk, jsonb_build_array(ok, '"Spa"'::jsonb), '22023', 'a bare word went on');
  perform pg_temp.refused(desk, '[]'::jsonb, '22023', 'an empty list was accepted');
  perform pg_temp.refused(desk, '{"what":"Spa"}'::jsonb, '22023', 'something not a list was accepted');
  perform pg_temp.refused(desk, null, '22023', 'no list was accepted');
  perform pg_temp.refused(desk, (select jsonb_agg(ok) from generate_series(1, 21)), '22023', '21 things went on');
  perform pg_temp.refused('00000000-0000-0000-0000-0000000044a3', jsonb_build_array(ok), '42501', 'the kitchen typed a price');
  perform pg_temp.refused('00000000-0000-0000-0000-0000000044a9', jsonb_build_array(ok), '22023', 'another hotel put something on');
end $$;
reset role;
do $$ begin
  if pg_temp.lines() <> 4 then raise exception 'FAIL 2: a refused list left % lines', pg_temp.lines(); end if;
end $$;
\echo 'PASS 2: one bad line, a double tap, 21 things, the kitchen or another hotel put nothing on'

-- ===== 3. A guest who has left, and somebody signed out ========================
update public.stays set checked_out_at = now() where id = current_setting('test.t')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000044a2"}';
do $$ begin
  begin
    perform public.add_charges(current_setting('test.t')::uuid, '[{"what":"Spa","area":"other","amount_minor":100}]');
    raise exception 'FAIL 3: a guest who left was charged';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon', 'public.add_charges(uuid, jsonb)', 'execute')
     or has_function_privilege('anon', 'private.add_charges(uuid, jsonb)', 'execute') then
    raise exception 'FAIL 3: somebody signed out may call it';
  end if;
end $$;
\echo 'PASS 3: a guest who has left cannot be charged, and nobody signed out can call it'

-- ===== 4. A discount with no name ==============================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000044a2"}';
do $$ begin
  if public.set_discount(current_setting('test.s')::uuid, 'percent', 10, null, '1470') <> 'done' then
    raise exception 'FAIL 4: a discount with no name was refused';
  end if;
  begin perform public.set_discount(current_setting('test.s')::uuid, null, 10, null, '1470');
    raise exception 'FAIL 4: a discount of no kind was accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin
  if pg_temp.owed() <> 13770000 then raise exception 'FAIL 4: 10 percent off 153,000 left %', pg_temp.owed(); end if;
  if (select discount_note from public.stays where id = current_setting('test.s')::uuid) is not null then
    raise exception 'FAIL 4: an empty name was kept as something';
  end if;
end $$;
\echo 'PASS 4: a percent alone is a discount'

rollback;
