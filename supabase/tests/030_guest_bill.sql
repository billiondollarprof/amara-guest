-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 030_guest_bill.sql: the guest's bill (20261216070000_guest_bill).
-- What a guest takes goes on the bill; what is owed counts the nights, the
-- charges and the payments for the bill; check out answers owes, without
-- spending a PIN try, until it is paid; only admin access lets a guest leave
-- owing, with the PIN, logged; only admin access takes a charge off, with
-- the PIN. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'owner-f@test.amara'),
  ('00000000-0000-0000-0000-0000000000f2', 'desk-f@test.amara'),
  ('00000000-0000-0000-0000-0000000000f3', 'kitchen-f@test.amara'),
  ('00000000-0000-0000-0000-0000000000f9', 'owner-g@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select set_config('test.v', public.create_venue('Hotel F')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f9"}';
select set_config('test.g', public.create_venue('Hotel G')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000000f2', 'front_desk'),
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000000f3', 'kitchen');
insert into private.user_pins (user_id, pin_hash) values
  ('00000000-0000-0000-0000-0000000000f1', extensions.crypt('2580', extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-0000000000f2', extensions.crypt('1470', extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-0000000000f9', extensions.crypt('9999', extensions.gen_salt('bf')));
-- A room type at 50,000 naira a night (5,000,000 kobo).
insert into public.room_types (venue_id, name, price_minor)
values (current_setting('test.v')::uuid, 'Deluxe', 5000000);
insert into public.rooms (venue_id, number, room_type_id)
select current_setting('test.v')::uuid, n, (select id from public.room_types where venue_id = current_setting('test.v')::uuid)
from unnest(array['701', '702']) n;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select set_config('test.s', (select stay_id from public.check_in(current_setting('test.v')::uuid,
  (select id from public.rooms where venue_id = current_setting('test.v')::uuid and number = '701'),
  'Ada Test'))::text, true);
select set_config('test.t', (select stay_id from public.check_in(current_setting('test.v')::uuid,
  (select id from public.rooms where venue_id = current_setting('test.v')::uuid and number = '702'),
  'Obi Test'))::text, true);
reset role;
-- Both are due out two nights after they came.
update public.stays set expected_checkout = (checked_in_at at time zone 'Africa/Lagos')::date + 2
where venue_id = current_setting('test.v')::uuid;

-- ===== 1. The desk puts what a guest takes on the bill =========================
-- A typed price is for the desk (20261222120000): the kitchen's charges come
-- from an order, at the menu's price.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
do $$
begin
  begin
    perform public.add_charge(current_setting('test.s')::uuid, 'Jollof rice', 'kitchen', 100);
    raise exception 'FAIL 1: the kitchen put a typed price on a bill';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select set_config('test.c', public.add_charge(current_setting('test.s')::uuid,
  '  Jollof   rice ', 'kitchen', 1200000)::text, true);
do $$
begin
  -- The same again within 30 seconds is a double tap.
  begin
    perform public.add_charge(current_setting('test.s')::uuid, 'jollof rice', 'kitchen', 1200000);
    raise exception 'FAIL 1: a double tap went on the bill twice';
  exception when unique_violation then null;
  end;
  begin
    perform public.add_charge(current_setting('test.s')::uuid, '', 'kitchen', 1200000);
    raise exception 'FAIL 1: a charge with no name went on';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.add_charge(current_setting('test.s')::uuid, 'Water', 'spa', 1000);
    raise exception 'FAIL 1: a charge for an area that does not exist went on';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.add_charge(current_setting('test.s')::uuid, 'Water', 'bar', 0);
    raise exception 'FAIL 1: a free charge went on';
  exception when invalid_parameter_value then null;
  end;
end $$;
-- The kitchen cannot read the bill: it is for those who deal with guests.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
do $$
begin
  if exists (select 1 from public.stay_charges) then
    raise exception 'FAIL 1: the kitchen can read guests'' bills';
  end if;
end $$;
-- Another hotel's owner cannot put anything on this hotel's bill.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f9"}';
do $$
begin
  begin
    perform public.add_charge(current_setting('test.s')::uuid, 'Champagne', 'bar', 9000000);
    raise exception 'FAIL 1: another hotel put a charge on this bill';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.stay_charges where stay_id = current_setting('test.s')::uuid) <> 1
     or (select what from public.stay_charges where id = current_setting('test.c')::uuid) <> 'Jollof rice' then
    raise exception 'FAIL 1: the bill does not hold exactly the one tidied charge';
  end if;
  if not exists (select 1 from public.activity_log where action = 'charge_added'
                 and record_id = current_setting('test.c')) then
    raise exception 'FAIL 1: the charge was not logged';
  end if;
end $$;
\echo 'PASS 1: what a guest takes goes on the bill once, from the desk only'

-- ===== 2. What is owed ========================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
do $$
begin
  -- 2 nights at 5,000,000 plus 1,200,000 of food.
  if public.stay_owed(current_setting('test.s')::uuid) <> 11200000 then
    raise exception 'FAIL 2: owed is % not 11200000', public.stay_owed(current_setting('test.s')::uuid);
  end if;
  perform public.record_payment(current_setting('test.s')::uuid, 10000000, 'transfer');
  -- An extra paid on the spot settles itself and changes nothing owed.
  perform public.record_payment(current_setting('test.s')::uuid, 300000, 'cash', 'extra');
  if public.stay_owed(current_setting('test.s')::uuid) <> 1200000 then
    raise exception 'FAIL 2: after paying, owed is % not 1200000', public.stay_owed(current_setting('test.s')::uuid);
  end if;
end $$;
-- Another hotel's owner learns nothing about this stay.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f9"}';
do $$
begin
  if public.stay_owed(current_setting('test.s')::uuid) is not null then
    raise exception 'FAIL 2: another hotel can read what this guest owes';
  end if;
end $$;
reset role;
\echo 'PASS 2: owed is the nights and the charges less the payments for the bill'

-- ===== 3. Check out waits until the bill is paid ==============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
do $$
begin
  if public.check_out(current_setting('test.s')::uuid, '0000') <> 'owes' then
    raise exception 'FAIL 3: a guest who owes was not refused';
  end if;
  -- Front desk cannot let a guest leave owing, even with the right PIN.
  begin
    perform public.check_out_owing(current_setting('test.s')::uuid, '1470');
    raise exception 'FAIL 3: front desk let a guest leave owing';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if (select checked_out_at from public.stays where id = current_setting('test.s')::uuid) is not null then
    raise exception 'FAIL 3: a guest who owes was checked out';
  end if;
  if (select failed_attempts from private.user_pins
      where user_id = '00000000-0000-0000-0000-0000000000f2') <> 0 then
    raise exception 'FAIL 3: owes spent a PIN try';
  end if;
end $$;
-- Paid in full, the same check out goes through.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
do $$
begin
  perform public.record_payment(current_setting('test.s')::uuid, 1200000, 'pos');
  if public.check_out(current_setting('test.s')::uuid, '1470') <> 'done' then
    raise exception 'FAIL 3: a guest who paid could not check out';
  end if;
end $$;
reset role;
\echo 'PASS 3: check out waits for the bill, without spending a PIN try'

-- ===== 4. Admin access lets a guest leave owing, with the PIN, logged =========
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
do $$
begin
  if public.check_out_owing(current_setting('test.t')::uuid, '1111') <> 'wrong_pin' then
    raise exception 'FAIL 4: a wrong PIN let a guest leave owing';
  end if;
  if public.check_out_owing(current_setting('test.t')::uuid, '2580') <> 'done' then
    raise exception 'FAIL 4: admin access with the PIN could not let a guest leave owing';
  end if;
end $$;
reset role;
do $$
begin
  if (select checked_out_at from public.stays where id = current_setting('test.t')::uuid) is null then
    raise exception 'FAIL 4: the guest was not checked out';
  end if;
  if not exists (select 1 from public.activity_log where action = 'left_owing'
                 and record_id = current_setting('test.t')) then
    raise exception 'FAIL 4: leaving owing was not logged';
  end if;
end $$;
\echo 'PASS 4: only admin access lets a guest leave owing, with the PIN, logged'

-- ===== 5. A charge comes off only with admin access and the PIN ===============
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
do $$
begin
  begin
    perform public.remove_charge(current_setting('test.c')::uuid, '1470');
    raise exception 'FAIL 5: front desk took a charge off';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
do $$
begin
  if public.remove_charge(current_setting('test.c')::uuid, '1111') <> 'wrong_pin' then
    raise exception 'FAIL 5: a wrong PIN took a charge off';
  end if;
  if public.remove_charge(current_setting('test.c')::uuid, '2580') <> 'done' then
    raise exception 'FAIL 5: admin access with the PIN could not take a charge off';
  end if;
  perform public.restore_charge(current_setting('test.c')::uuid);
end $$;
reset role;
do $$
begin
  if (select archived_at from public.stay_charges where id = current_setting('test.c')::uuid) is not null then
    raise exception 'FAIL 5: the charge did not go back on';
  end if;
  if (select count(*) from public.activity_log where record_id = current_setting('test.c')
      and action in ('charge_removed', 'charge_restored')) <> 2 then
    raise exception 'FAIL 5: taking off and putting back were not both logged';
  end if;
end $$;
-- Nobody can write to the table directly.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
do $$
begin
  begin
    update public.stay_charges set amount_minor = 1 where id = current_setting('test.c')::uuid;
    raise exception 'FAIL 5: a charge was changed directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 5: only admin access takes a charge off, with the PIN, and it can go back'

rollback;
