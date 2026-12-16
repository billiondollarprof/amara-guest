-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 035_booking_money.sql: money on a booking (20261216170000, BOOKINGS-AND-
-- BILLS.md sections 2 to 4). Only admin access sets the hotel's rule; money
-- on a booking is taken once, by the desk; an unpaid booking's room may go to
-- a walk-in by transfer, a held one never; check in takes money, unless the
-- booking was paid; the booking's money moves to the stay; a release needs
-- the PIN, never refunds more than was paid, and happens once; expired only
-- when the nights have passed; another hotel reaches nothing. Made up
-- people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000035a1', 'owner-p@test.amara'),
  ('00000000-0000-0000-0000-0000000035a2', 'desk-p@test.amara'),
  ('00000000-0000-0000-0000-0000000035a3', 'kitchen-p@test.amara'),
  ('00000000-0000-0000-0000-0000000035b1', 'owner-q@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000035a1"}';
select set_config('test.p', public.create_venue('Hotel P')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000035b1"}';
select set_config('test.q', public.create_venue('Hotel Q')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000035a2', 'front_desk'),
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000035a3', 'kitchen');
-- Front desk's PIN is 1470.
insert into private.user_pins (user_id, pin_hash) values
  ('00000000-0000-0000-0000-0000000035a2', extensions.crypt('1470', extensions.gen_salt('bf')));
-- Deluxe, ₦100,000 a night.
insert into public.room_types (venue_id, name, price_minor)
values (current_setting('test.p')::uuid, 'Deluxe', 10000000);
insert into public.rooms (venue_id, number, room_type_id)
select current_setting('test.p')::uuid, n,
       (select id from public.room_types where venue_id = current_setting('test.p')::uuid)
from unnest(array['801', '802', '803', '804', '805', '806']) n;
select set_config('test.today', private.venue_today(current_setting('test.p')::uuid)::text, true);
-- Bookings by name: unpaid tonight in 801, paid tonight in 802, two nights
-- from tomorrow in 803, one whose nights have passed in 804, unpaid
-- tonight in 805 for the arrival check, and paid tonight in 806.
insert into public.bookings (venue_id, room_id, guest_name, arrives_on, leaves_on)
select current_setting('test.p')::uuid, r.id, x.who,
       current_setting('test.today')::date + x.a, current_setting('test.today')::date + x.l
from (values ('801', 'Unpaid Una', 0, 2), ('802', 'Paid Pat', 0, 2), ('803', 'Later Lola', 1, 3),
             ('804', 'Gone Gbenga', -3, -1), ('805', 'Arriving Ada', 0, 1),
             ('806', 'Prepaid Pele', 0, 1)) x(n, who, a, l)
join public.rooms r on r.number = x.n and r.venue_id = current_setting('test.p')::uuid;
select set_config('test.b' || md5(guest_name), id::text, true) from public.bookings
where venue_id = current_setting('test.p')::uuid;
create function pg_temp.bk(n text) returns uuid language sql as $$
  select current_setting('test.b' || md5(n))::uuid $$;
create function pg_temp.room(n text) returns uuid language sql as $$
  select id from public.rooms where venue_id = current_setting('test.p')::uuid and number = n $$;
create function pg_temp.as_who(u text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u)::text, true) $$;
-- Runs a statement and checks it fails with the words given.
create function pg_temp.fails(q text, want text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if sqlerrm <> want then raise exception 'FAIL: % said %, not %', q, sqlerrm, want; end if;
    return;
  end;
  raise exception 'FAIL: % was allowed', q;
end $$;
grant execute on function pg_temp.bk(text), pg_temp.room(text), pg_temp.as_who(text),
  pg_temp.fails(text, text) to authenticated;
create function pg_temp.state(n text) returns record language sql as $$
  select held, expired, paid_minor, refunded_minor, needs_minor
  from private.booking_money(pg_temp.bk(n)) $$;
create function pg_temp.held(n text) returns boolean language sql as $$
  select held from private.booking_money(pg_temp.bk(n)) $$;

-- ===== 1. Only admin access sets the hotel's rule =============================
set local role authenticated;
select pg_temp.as_who('00000000-0000-0000-0000-0000000035a2');
select pg_temp.fails(format('select public.set_booking_rule(%L, %L)', current_setting('test.p'), 'full'),
  'Only admin access can do this');
select pg_temp.as_who('00000000-0000-0000-0000-0000000035b1');
select pg_temp.fails(format('select public.set_booking_rule(%L, %L)', current_setting('test.p'), 'full'),
  'Only admin access can do this');
select pg_temp.as_who('00000000-0000-0000-0000-0000000035a1');
select pg_temp.fails(format('select public.set_booking_rule(%L, %L)', current_setting('test.p'), 'some'),
  'bad_rule');
select public.set_booking_rule(current_setting('test.p')::uuid, 'part');
reset role;
do $$ begin
  if (select booking_payment from public.venues where id = current_setting('test.p')::uuid) <> 'part' then
    raise exception 'FAIL 1: the rule was not kept';
  end if;
end $$;
\echo 'PASS 1: only admin access sets the booking rule; a rule not on the list is refused'

-- ===== 2. Money on a booking ==================================================
set local role authenticated;
select pg_temp.as_who('00000000-0000-0000-0000-0000000035a3');
select pg_temp.fails(format('select public.booking_pay(%L, 5000000, %L)', pg_temp.bk('Paid Pat'), 'cash'),
  'Only front desk or admin access can do this');
select pg_temp.as_who('00000000-0000-0000-0000-0000000035b1');
select pg_temp.fails(format('select public.booking_pay(%L, 5000000, %L)', pg_temp.bk('Paid Pat'), 'cash'),
  'booking_not_here');
select pg_temp.as_who('00000000-0000-0000-0000-0000000035a2');
select pg_temp.fails(format('select public.booking_pay(%L, 0, %L)', pg_temp.bk('Paid Pat'), 'cash'), 'bad_amount');
select pg_temp.fails(format('select public.booking_pay(%L, 100, %L)', pg_temp.bk('Paid Pat'), 'gold'), 'bad_method');
select public.booking_pay(pg_temp.bk('Paid Pat'), 5000000, 'transfer');
select pg_temp.fails(format('select public.booking_pay(%L, 5000000, %L)', pg_temp.bk('Paid Pat'), 'transfer'),
  'just_recorded');
select public.booking_pay(pg_temp.bk('Prepaid Pele'), 10000000, 'online');
-- What the desk sees.
do $$
declare v record;
begin
  select * into v from public.booking_states(current_setting('test.p')::uuid)
  where booking_id = pg_temp.bk('Paid Pat');
  if v.paid_minor <> 5000000 or v.price_minor <> 20000000 or not v.held or v.expired then
    raise exception 'FAIL 2: Paid Pat reads %', v;
  end if;
  select * into v from public.booking_states(current_setting('test.p')::uuid)
  where booking_id = pg_temp.bk('Unpaid Una');
  if v.paid_minor <> 0 or v.held then raise exception 'FAIL 2: Unpaid Una reads %', v; end if;
  select * into v from public.booking_states(current_setting('test.p')::uuid)
  where booking_id = pg_temp.bk('Gone Gbenga');
  if not v.expired then raise exception 'FAIL 2: Gone Gbenga is not expired'; end if;
end $$;
select pg_temp.as_who('00000000-0000-0000-0000-0000000035b1');
do $$ begin
  begin
    perform * from public.booking_states(current_setting('test.p')::uuid);
    raise exception 'FAIL 2: another hotel read the booking states';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.payments where venue_id = current_setting('test.p')::uuid)
     or exists (select 1 from public.refunds where venue_id = current_setting('test.p')::uuid) then
    raise exception 'FAIL 2: another hotel read the money';
  end if;
end $$;
reset role;
-- The rule decides what holds: half paid holds under part, not under full.
update public.venues set booking_payment = 'full' where id = current_setting('test.p')::uuid;
do $$ begin
  if pg_temp.held('Paid Pat') then raise exception 'FAIL 2: half paid held under full'; end if;
  if not pg_temp.held('Prepaid Pele') then raise exception 'FAIL 2: paid in full did not hold'; end if;
end $$;
update public.venues set booking_payment = 'none' where id = current_setting('test.p')::uuid;
do $$ begin
  if pg_temp.held('Unpaid Una') then raise exception 'FAIL 2: unpaid held under none'; end if;
  if not pg_temp.held('Paid Pat') then raise exception 'FAIL 2: paid did not hold under none'; end if;
end $$;
\echo 'PASS 2: the desk takes money on a booking once; the rule decides what holds; another hotel sees nothing'

-- ===== 3. Walk-ins: transfer an unpaid booking, never a held one ==============
set local role authenticated;
select pg_temp.as_who('00000000-0000-0000-0000-0000000035a2');
select pg_temp.fails(format(
  'select * from public.check_in_paid(%L, %L, %L, null, %L, 2000000, %L)',
  current_setting('test.p'), pg_temp.room('801'), 'Walk In', '{}', 'cash'), 'room_booked');
select pg_temp.fails(format(
  'select * from public.booking_transfer(%L, %L, null, %L, 2000000, %L)',
  pg_temp.bk('Paid Pat'), 'Walk In', '{}', 'cash'), 'booking_paid');
select pg_temp.fails(format(
  'select * from public.booking_transfer(%L, %L, null, %L, 2000000, %L)',
  pg_temp.bk('Later Lola'), 'Walk In', '{}', 'cash'), 'booking_not_today');
select pg_temp.fails(format(
  'select * from public.booking_transfer(%L, %L, null, %L, 0, %L)',
  pg_temp.bk('Unpaid Una'), 'Walk In', '{}', 'cash'), 'needs_payment');
select set_config('test.walkin', (select stay_id from public.booking_transfer(
  pg_temp.bk('Unpaid Una'), 'Walk In', '+2348030000351', '{}', 2000000, 'cash'))::text, true);
select pg_temp.fails(format(
  'select * from public.booking_transfer(%L, %L, null, %L, 2000000, %L)',
  pg_temp.bk('Unpaid Una'), 'Walk Again', '{}', 'cash'), 'booking_not_open');
-- A walk-in must pay something now.
select pg_temp.fails(format(
  'select * from public.check_in_paid(%L, %L, %L, null, %L, 0, %L)',
  current_setting('test.p'), pg_temp.room('803'), 'No Money', '{}', 'cash'), 'needs_payment');
reset role;
do $$ begin
  if (select status || '/' || release_reason from public.bookings where id = pg_temp.bk('Unpaid Una'))
     <> 'released/transferred' then
    raise exception 'FAIL 3: the unpaid booking was not marked transferred';
  end if;
  if (select sum(amount_minor) from public.payments where stay_id = current_setting('test.walkin')::uuid)
     <> 2000000 then
    raise exception 'FAIL 3: the walk-in''s money is not on their stay';
  end if;
  if exists (select 1 from public.stays s join public.guests g on g.id = s.guest_id
             where s.room_id = pg_temp.room('803') and s.checked_out_at is null) then
    raise exception 'FAIL 3: a walk-in paying nothing was checked in';
  end if;
end $$;
\echo 'PASS 3: an unpaid booking''s room goes to a walk-in by transfer, once; a held one never; check in takes money'

-- ===== 4. A booking arrives; its money moves to the stay ======================
set local role authenticated;
select pg_temp.as_who('00000000-0000-0000-0000-0000000035a2');
select pg_temp.fails(format('select * from public.booking_arrive(%L, %L, 0, %L)',
  pg_temp.bk('Arriving Ada'), '{}', 'cash'), 'needs_payment');
select set_config('test.pele', (select stay_id from public.booking_arrive(
  pg_temp.bk('Prepaid Pele'), '{}', 0, 'cash'))::text, true);
select set_config('test.ada', (select stay_id from public.booking_arrive(
  pg_temp.bk('Arriving Ada'), '{}', 3000000, 'pos'))::text, true);
reset role;
do $$ begin
  if (select sum(amount_minor) from public.payments where stay_id = current_setting('test.pele')::uuid)
     <> 10000000 then
    raise exception 'FAIL 4: the booking''s money did not move to the stay';
  end if;
  if (select sum(amount_minor) from public.payments where stay_id = current_setting('test.ada')::uuid)
     <> 3000000 then
    raise exception 'FAIL 4: the money paid at arrival is not on the stay';
  end if;
end $$;
\echo 'PASS 4: a paid booking arrives paying nothing more, an unpaid one must pay; the money moves to the stay'

-- ===== 5. Release with the PIN, refunding none, part or all ===================
set local role authenticated;
select pg_temp.as_who('00000000-0000-0000-0000-0000000035a3');
select pg_temp.fails(format('select public.booking_release(%L, %L, 0, null, %L)',
  pg_temp.bk('Paid Pat'), 'changed_mind', '1470'), 'Only front desk or admin access can do this');
select pg_temp.as_who('00000000-0000-0000-0000-0000000035b1');
select pg_temp.fails(format('select public.booking_release(%L, %L, 0, null, %L)',
  pg_temp.bk('Paid Pat'), 'changed_mind', '1470'), 'booking_not_here');
select pg_temp.as_who('00000000-0000-0000-0000-0000000035a2');
select pg_temp.fails(format('select public.booking_release(%L, %L, 5000001, %L, %L)',
  pg_temp.bk('Paid Pat'), 'changed_mind', 'cash', '1470'), 'bad_refund');
select pg_temp.fails(format('select public.booking_release(%L, %L, -1, %L, %L)',
  pg_temp.bk('Paid Pat'), 'changed_mind', 'cash', '1470'), 'bad_refund');
select pg_temp.fails(format('select public.booking_release(%L, %L, 1000, null, %L)',
  pg_temp.bk('Paid Pat'), 'changed_mind', '1470'), 'bad_method');
select pg_temp.fails(format('select public.booking_release(%L, %L, 0, null, %L)',
  pg_temp.bk('Paid Pat'), 'expired', '1470'), 'not_expired');
select pg_temp.fails(format('select public.booking_release(%L, %L, 0, null, %L)',
  pg_temp.bk('Paid Pat'), 'bored', '1470'), 'bad_reason');
do $$ begin
  if public.booking_release(pg_temp.bk('Paid Pat'), 'changed_mind', 2000000, 'cash', '0000') <> 'wrong_pin' then
    raise exception 'FAIL 5: a wrong PIN released the booking';
  end if;
  if public.booking_release(pg_temp.bk('Paid Pat'), 'changed_mind', 2000000, 'cash', '1470') <> 'done' then
    raise exception 'FAIL 5: the right PIN did not release';
  end if;
  if public.booking_release(pg_temp.bk('Gone Gbenga'), 'expired', 0, null, '1470') <> 'done' then
    raise exception 'FAIL 5: an expired booking was not released';
  end if;
end $$;
select pg_temp.fails(format('select public.booking_release(%L, %L, 2000000, %L, %L)',
  pg_temp.bk('Paid Pat'), 'changed_mind', 'cash', '1470'), 'booking_not_open');
reset role;
do $$ begin
  if (select count(*) || '/' || sum(amount_minor) from public.refunds
      where booking_id = pg_temp.bk('Paid Pat')) <> '1/2000000' then
    raise exception 'FAIL 5: the refund was not kept once';
  end if;
  if (select status || '/' || release_reason from public.bookings where id = pg_temp.bk('Paid Pat'))
     <> 'released/changed_mind' then
    raise exception 'FAIL 5: Paid Pat is not released';
  end if;
  -- The room is free again for a walk-in.
  if private.room_clash(pg_temp.room('802'), current_setting('test.today')::date,
                        current_setting('test.today')::date + 1) is not null then
    raise exception 'FAIL 5: the released room is still taken';
  end if;
end $$;
\echo 'PASS 5: release needs the PIN and the desk, refunds never more than paid, once; expired only when it is'

rollback;
