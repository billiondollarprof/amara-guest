-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 042_bill_discount.sql: a discount on a guest's bill (20261222090000).
-- The front desk or admin access gives a coupon (a percent or an amount) with
-- the PIN; what is owed drops by it, never below nothing; it can be cleared;
-- the kitchen, a wrong PIN, another hotel, a bad kind or value, and a guest
-- who has left change nothing. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000042a1', 'admin-d@test.amara'),
  ('00000000-0000-0000-0000-0000000042a2', 'desk-d@test.amara'),
  ('00000000-0000-0000-0000-0000000042a3', 'kitchen-d@test.amara'),
  ('00000000-0000-0000-0000-0000000042a9', 'admin-e@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000042a1"}';
select set_config('test.v', public.create_venue('Hotel D')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000042a9"}';
select set_config('test.g', public.create_venue('Hotel E')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000042a2', 'front_desk'),
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000042a3', 'kitchen');
insert into private.user_pins (user_id, pin_hash) values
  ('00000000-0000-0000-0000-0000000042a2', extensions.crypt('1470', extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-0000000042a3', extensions.crypt('1111', extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-0000000042a9', extensions.crypt('9999', extensions.gen_salt('bf')));
insert into public.room_types (venue_id, name, price_minor)
values (current_setting('test.v')::uuid, 'Deluxe', 5000000);
insert into public.rooms (venue_id, number, room_type_id)
select current_setting('test.v')::uuid, n,
  (select id from public.room_types where venue_id = current_setting('test.v')::uuid)
from unnest(array['801', '802']) n;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000042a2"}';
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

-- ===== 1. A percent coupon, with the PIN ======================================
do $$ begin
  if pg_temp.owed() <> 11200000 then raise exception 'FAIL 1: owed % before any discount', pg_temp.owed(); end if;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000042a2"}';
do $$ begin
  if public.set_discount(current_setting('test.s')::uuid, 'percent', 10, 'Welcome back', '0000') <> 'wrong_pin' then
    raise exception 'FAIL 1: a wrong PIN gave a discount';
  end if;
end $$;
reset role;
do $$ begin
  if pg_temp.owed() <> 11200000 then raise exception 'FAIL 1: a wrong PIN changed what is owed'; end if;
end $$;
set local role authenticated;
select public.set_discount(current_setting('test.s')::uuid, 'percent', 10, '  Welcome back ', '1470');
reset role;
do $$ begin
  if pg_temp.owed() <> 10080000 then raise exception 'FAIL 1: 10 percent off 112,000 left %', pg_temp.owed(); end if;
  if (select discount_note from public.stays where id = current_setting('test.s')::uuid) <> 'Welcome back' then
    raise exception 'FAIL 1: the coupon name was not kept tidy';
  end if;
end $$;
\echo 'PASS 1: a percent coupon with the PIN takes that much off what is owed'

-- ===== 2. An amount, capped; replaced; cleared ================================
set local role authenticated;
select public.set_discount(current_setting('test.s')::uuid, 'amount', 2000000000, 'Big coupon', '1470');
reset role;
do $$ begin
  if pg_temp.owed() <> 0 then raise exception 'FAIL 2: a huge coupon left % owed', pg_temp.owed(); end if;
end $$;
set local role authenticated;
select public.set_discount(current_setting('test.s')::uuid, 'amount', 1000000, 'Coupon 10k', '1470');
reset role;
do $$ begin
  if pg_temp.owed() <> 10200000 then raise exception 'FAIL 2: an amount of 10,000 left %', pg_temp.owed(); end if;
  if (select count(*) from public.stays where id = current_setting('test.s')::uuid and discount_kind = 'amount') <> 1 then
    raise exception 'FAIL 2: the second coupon did not replace the first';
  end if;
end $$;
set local role authenticated;
select public.clear_discount(current_setting('test.s')::uuid, '1470');
reset role;
do $$ begin
  if pg_temp.owed() <> 11200000 then raise exception 'FAIL 2: clearing did not restore what is owed'; end if;
end $$;
\echo 'PASS 2: an amount is capped at the bill, a new coupon replaces the old, clearing restores it'

-- ===== 3. Who and what is refused =============================================
set local role authenticated;
create function pg_temp.refused(who text, kind text, val bigint, note text, state text, why text)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
  begin
    perform public.set_discount(current_setting('test.s')::uuid, kind, val, note, '1111');
    raise exception 'FAIL 3: %', why;
  exception when others then
    if sqlstate <> state then raise exception 'FAIL 3: % (got %)', why, sqlstate; end if;
  end;
end $$;
do $$ begin
  perform pg_temp.refused('00000000-0000-0000-0000-0000000042a3', 'percent', 10, 'x', '42501', 'the kitchen gave a discount');
  perform pg_temp.refused('00000000-0000-0000-0000-0000000042a9', 'percent', 10, 'x', '22023', 'another hotel gave a discount');
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000042a2"}';
do $$
begin
  begin perform public.set_discount(current_setting('test.s')::uuid, 'free', 10, 'x', '1470');
    raise exception 'FAIL 3: an unknown kind was accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.set_discount(current_setting('test.s')::uuid, 'percent', 101, 'x', '1470');
    raise exception 'FAIL 3: 101 percent was accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.set_discount(current_setting('test.s')::uuid, 'amount', 0, 'x', '1470');
    raise exception 'FAIL 3: a zero discount was accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.set_discount(current_setting('test.s')::uuid, 'amount', 100, repeat('x', 41), '1470');
    raise exception 'FAIL 3: a name of 41 letters was accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin
  if pg_temp.owed() <> 11200000 or exists (select 1 from public.stays where discount_kind is not null) then
    raise exception 'FAIL 3: a refused try changed a bill';
  end if;
end $$;
\echo 'PASS 3: the kitchen, another hotel, a bad kind or value, or a name too long change nothing'

-- ===== 4. A guest who has left ================================================
update public.stays set checked_out_at = now() where id = current_setting('test.t')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000042a2"}';
do $$ begin
  begin perform public.set_discount(current_setting('test.t')::uuid, 'percent', 10, 'Late', '1470');
    raise exception 'FAIL 4: a guest who left was given a discount';
  exception when invalid_parameter_value then null; end;
end $$;
\echo 'PASS 4: a guest who has left cannot be given a discount'

reset role;
rollback;
