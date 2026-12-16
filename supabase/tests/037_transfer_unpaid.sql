-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 037_transfer_unpaid.sql: a booking with any money on it is never passed to
-- a walk-in, even when, under "paid in full", the money does not hold the
-- room (20261216180000_transfer_unpaid); nor cancelled by staff: it is
-- released, with its refund decided. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000037a1', 'owner-t@test.amara');
insert into private.user_pins (user_id, pin_hash) values
  ('00000000-0000-0000-0000-0000000037a1', extensions.crypt('2580', extensions.gen_salt('bf')));
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000037a1"}';
select set_config('test.t', public.create_venue('Hotel T')::text, true);
select public.set_booking_rule(current_setting('test.t')::uuid, 'full');
reset role;
insert into public.room_types (venue_id, name, price_minor)
values (current_setting('test.t')::uuid, 'Deluxe', 10000000);
insert into public.rooms (venue_id, number, room_type_id)
select current_setting('test.t')::uuid, '901',
       (select id from public.room_types where venue_id = current_setting('test.t')::uuid);
insert into public.bookings (venue_id, room_id, guest_name, arrives_on, leaves_on)
select current_setting('test.t')::uuid, r.id, 'Part Paid Pam',
       private.venue_today(r.venue_id), private.venue_today(r.venue_id) + 2
from public.rooms r where r.venue_id = current_setting('test.t')::uuid;
select set_config('test.pam', (select id::text from public.bookings
  where venue_id = current_setting('test.t')::uuid), true);

set local role authenticated;
do $$
declare v record;
begin
  perform public.booking_pay(current_setting('test.pam')::uuid, 5000000, 'cash');
  select * into v from public.booking_states(current_setting('test.t')::uuid);
  if v.held then raise exception 'FAIL 1: half of the stay held the room under full'; end if;
  begin
    perform * from public.booking_transfer(current_setting('test.pam')::uuid, 'Walk In', null,
                                           '{}', 2000000, 'cash');
    raise exception 'FAIL 1: a part paid booking went to a walk-in';
  exception when unique_violation then
    if sqlerrm <> 'booking_paid' then raise; end if;
  end;
  begin
    perform public.booking_cancel(current_setting('test.pam')::uuid, '2580');
    raise exception 'FAIL 2: a booking with money on it was cancelled';
  exception when unique_violation then
    if sqlerrm <> 'has_money' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  if (select status from public.bookings where id = current_setting('test.pam')::uuid) <> 'booked' then
    raise exception 'FAIL 1: the part paid booking was let go';
  end if;
end $$;
\echo 'PASS 1: a booking with money on it is released with its refund, never passed to a walk-in'
\echo 'PASS 2: nor cancelled by staff'
rollback;
