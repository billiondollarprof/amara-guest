-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 012_payments.sql: a stay's price a night, its expected checkout, and the
-- payments taken for it. Made up hotels only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.room_types (venue_id, name, price_minor)
values (current_setting('test.a')::uuid, 'Suite', 12000000);
insert into public.rooms (venue_id, number, room_type_id)
select current_setting('test.a')::uuid, '101', id from public.room_types where venue_id in (select id from public.venues where created_at = now()) and name = 'Suite';
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '102');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');

-- ===== 1. A stay keeps the price a night it checked in at ======================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select set_config('test.s1', (select stay_id from public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), 'Ada Test'))::text, true);
select set_config('test.s2', (select stay_id from public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102'), 'Bo Test'))::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
update public.room_types set price_minor = 15000000 where name = 'Suite';
reset role;
do $$
begin
  if (select night_price_minor from public.stays where venue_id in (select id from public.venues where created_at = now()) and id = current_setting('test.s1')::uuid) is distinct from 12000000::bigint then
    raise exception 'FAIL 1: the stay did not keep the price it checked in at';
  end if;
  if (select night_price_minor from public.stays where venue_id in (select id from public.venues where created_at = now()) and id = current_setting('test.s2')::uuid) is not null then
    raise exception 'FAIL 1: a room with no type got a price';
  end if;
end $$;
\echo 'PASS 1: a stay keeps the price a night it checked in at'

-- ===== 2. The expected checkout ================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select public.set_checkout(current_setting('test.s1')::uuid, current_date + 3);
do $$
declare bad date;
begin
  foreach bad in array array[current_date - 1, current_date, current_date + 400] loop
    begin
      perform public.set_checkout(current_setting('test.s1')::uuid, bad);
      raise exception 'FAIL 2: checkout % was taken', bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
end $$;
reset role;
do $$
begin
  if (select expected_checkout from public.stays where venue_id in (select id from public.venues where created_at = now()) and id = current_setting('test.s1')::uuid) is distinct from current_date + 3 then
    raise exception 'FAIL 2: front desk could not set the checkout';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'checkout_changed') then
    raise exception 'FAIL 2: the change was not logged';
  end if;
end $$;
-- Hotel B cannot change hotel A's stay.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
do $$
begin
  begin
    perform public.set_checkout(current_setting('test.s1')::uuid, current_date + 5);
    raise exception 'FAIL 2: hotel B changed hotel A''s checkout';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
\echo 'PASS 2: front desk sets the checkout; past, today, far off and other hotels refused'

-- ===== 3. Payments: recorded, logged, and a double tap is one ==================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select public.record_payment(current_setting('test.s1')::uuid, 12000000, 'cash');
select public.record_payment(current_setting('test.s1')::uuid, 500000, 'pos', 'extra', '  Laundry   service ');
do $$
begin
  begin
    perform public.record_payment(current_setting('test.s1')::uuid, 12000000, 'transfer');
    raise exception 'FAIL 3: the same amount twice in 3 minutes was taken';
  exception when unique_violation then null;
  end;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.payments where venue_id in (select id from public.venues where created_at = now()) and stay_id = current_setting('test.s1')::uuid) is distinct from 2 then
    raise exception 'FAIL 3: expected exactly 2 payments';
  end if;
  if (select note from public.payments where venue_id in (select id from public.venues where created_at = now()) and purpose = 'extra') is distinct from 'Laundry service' then
    raise exception 'FAIL 3: the note was not tidied';
  end if;
  if exists (select 1 from public.payments where venue_id in (select id from public.venues where created_at = now()) and taken_by is distinct from '00000000-0000-0000-0000-0000000000a2') then
    raise exception 'FAIL 3: a payment does not name who took it';
  end if;
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'payment_recorded') is distinct from 2 then
    raise exception 'FAIL 3: payments were not logged';
  end if;
end $$;
\echo 'PASS 3: payments are recorded and logged; a double tap counts once'

-- ===== 4. Junk is refused ======================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  begin
    perform public.record_payment(current_setting('test.s2')::uuid, 0, 'cash');
    raise exception 'FAIL 4: a zero payment was taken';
  exception when check_violation then null;
  end;
  begin
    perform public.record_payment(current_setting('test.s2')::uuid, -500, 'cash');
    raise exception 'FAIL 4: a minus payment was taken';
  exception when check_violation then null;
  end;
  begin
    perform public.record_payment(current_setting('test.s2')::uuid, 500, 'bitcoin');
    raise exception 'FAIL 4: an unknown method was taken';
  exception when check_violation then null;
  end;
  begin
    perform public.record_payment(current_setting('test.s2')::uuid, 500, 'cash', 'tip');
    raise exception 'FAIL 4: an unknown purpose was taken';
  exception when check_violation then null;
  end;
  begin
    perform public.record_payment(current_setting('test.s2')::uuid, 500, 'cash', 'extra', repeat('x', 121));
    raise exception 'FAIL 4: a long note was taken';
  exception when check_violation then null;
  end;
end $$;
reset role;
\echo 'PASS 4: zero, minus, unknown methods and purposes, and long notes are refused'

-- ===== 5. Payments go only through the door, and never away ====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    insert into public.payments (venue_id, stay_id, amount_minor, method)
    values (current_setting('test.a')::uuid, current_setting('test.s1')::uuid, 1, 'cash');
    raise exception 'FAIL 5: a payment was written past record_payment';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.payments set amount_minor = 1;
    raise exception 'FAIL 5: a payment was changed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.payments where venue_id in (select id from public.venues where created_at = now());
    raise exception 'FAIL 5: a payment was deleted';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Hotel B cannot pay into, or see, hotel A's stay.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
do $$
begin
  begin
    perform public.record_payment(current_setting('test.s1')::uuid, 100, 'cash');
    raise exception 'FAIL 5: hotel B paid into hotel A''s stay';
  exception when invalid_parameter_value then null;
  end;
  if exists (select 1 from public.payments where venue_id in (select id from public.venues where created_at = now())) then
    raise exception 'FAIL 5: hotel B sees hotel A''s payments';
  end if;
end $$;
reset role;
\echo 'PASS 5: payments go only through record_payment, never change, and stay in their hotel'

-- ===== 6. A guest who has left can still settle; their checkout is closed ======
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select private.check_out(current_setting('test.s2')::uuid);
select public.record_payment(current_setting('test.s2')::uuid, 700000, 'transfer');
do $$
begin
  begin
    perform public.set_checkout(current_setting('test.s2')::uuid, current_date + 2);
    raise exception 'FAIL 6: a closed stay''s checkout was changed';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
\echo 'PASS 6: a guest who has left can still pay; their checkout cannot change'

rollback;
