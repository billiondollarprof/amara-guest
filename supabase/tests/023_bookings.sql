-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 023_bookings.sql: bookings (20261215130000_bookings, BUILD B.1). A booking
-- needs a name and good days; a room is never booked twice for a night, nor
-- booked while a guest still holds it; a walk-in cannot take a room booked
-- for tonight; a stay cannot run into the next booking; Check in from the
-- booking types nothing again and sets the checkout day; change and cancel
-- by the rules; only those at the desk book, only those who deal with
-- guests see bookings; one venue never reaches another. Made up people;
-- rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000071', 'owner-h@test.amara'),
  ('00000000-0000-0000-0000-000000000072', 'desk-h@test.amara'),
  ('00000000-0000-0000-0000-000000000073', 'kitchen-h@test.amara'),
  ('00000000-0000-0000-0000-000000000081', 'owner-i@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000071"}';
select set_config('test.h', public.create_venue('Hotel H')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000081"}';
select set_config('test.i', public.create_venue('Hotel I')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.h')::uuid, '00000000-0000-0000-0000-000000000072', 'front_desk'),
  (current_setting('test.h')::uuid, '00000000-0000-0000-0000-000000000073', 'kitchen');
insert into public.rooms (venue_id, number) values
  (current_setting('test.h')::uuid, '101'), (current_setting('test.h')::uuid, '102'),
  (current_setting('test.h')::uuid, '103'), (current_setting('test.h')::uuid, '104'),
  (current_setting('test.i')::uuid, '901');
insert into public.rooms (venue_id, number, archived_at) values
  (current_setting('test.h')::uuid, '199', now());
select set_config('test.today', private.venue_today(current_setting('test.h')::uuid)::text, true);

-- Room ids by number, for the checks below.
select set_config('test.r' || number, id::text, true) from public.rooms
where venue_id in (current_setting('test.h')::uuid, current_setting('test.i')::uuid);
create function pg_temp.room(n text) returns uuid language sql as $$
  select current_setting('test.r' || n)::uuid
$$;
create function pg_temp.d(n int) returns date language sql as $$
  select current_setting('test.today')::date + n
$$;

-- ===== 1. Bad answers are refused ==============================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000072"}';
do $$
declare h uuid := current_setting('test.h')::uuid;
begin
  begin perform public.book(h, pg_temp.room('101'), '  ', null, pg_temp.d(1), pg_temp.d(2));
    raise exception 'FAIL 1: a booking with no name was taken';
  exception when invalid_parameter_value then null; end;
  begin perform public.book(h, pg_temp.room('101'), 'Ada Obi', '12', pg_temp.d(1), pg_temp.d(2));
    raise exception 'FAIL 1: a wrong phone was taken';
  exception when invalid_parameter_value then null; end;
  begin perform public.book(h, pg_temp.room('101'), 'Ada Obi', null, pg_temp.d(2), pg_temp.d(2));
    raise exception 'FAIL 1: a booking leaving the day it arrives was taken';
  exception when invalid_parameter_value then null; end;
  begin perform public.book(h, pg_temp.room('101'), 'Ada Obi', null, pg_temp.d(-1), pg_temp.d(2));
    raise exception 'FAIL 1: a booking starting yesterday was taken';
  exception when invalid_parameter_value then null; end;
  begin perform public.book(h, pg_temp.room('101'), 'Ada Obi', null, pg_temp.d(1), pg_temp.d(400));
    raise exception 'FAIL 1: a booking of more than a year was taken';
  exception when invalid_parameter_value then null; end;
  begin perform public.book(h, pg_temp.room('199'), 'Ada Obi', null, pg_temp.d(1), pg_temp.d(2));
    raise exception 'FAIL 1: a room taken out of use was booked';
  exception when invalid_parameter_value then null; end;
  begin perform public.book(h, pg_temp.room('901'), 'Ada Obi', null, pg_temp.d(1), pg_temp.d(2));
    raise exception 'FAIL 1: another venue''s room was booked';
  exception when invalid_parameter_value then null; end;
  if exists (select 1 from public.bookings where venue_id = h) then
    raise exception 'FAIL 1: a refused booking left a row';
  end if;
end $$;
\echo 'PASS 1: no name, a wrong phone, bad days, a room out of use or elsewhere: refused'

-- ===== 2. A night is never booked twice ========================================
do $$
declare h uuid := current_setting('test.h')::uuid;
begin
  perform set_config('test.b1', public.book(h, pg_temp.room('101'), ' Ada   Obi ', '0803 123 4567',
                                            pg_temp.d(3), pg_temp.d(6))::text, true);
  begin perform public.book(h, pg_temp.room('101'), 'Bayo Ade', null, pg_temp.d(5), pg_temp.d(8));
    raise exception 'FAIL 2: a night already booked was booked again';
  exception when unique_violation then null; end;
  begin perform public.book(h, pg_temp.room('101'), 'Bayo Ade', null, pg_temp.d(1), pg_temp.d(10));
    raise exception 'FAIL 2: a booking around another was taken';
  exception when unique_violation then null; end;
  -- Leaving the morning the next one arrives is fine, both ways.
  perform public.book(h, pg_temp.room('101'), 'Bayo Ade', null, pg_temp.d(6), pg_temp.d(8));
  perform public.book(h, pg_temp.room('101'), 'Chi Eze', null, pg_temp.d(1), pg_temp.d(3));
  if not exists (select 1 from public.bookings where id = current_setting('test.b1')::uuid
      and guest_name = 'Ada Obi' and guest_phone = '+2348031234567' and status = 'booked'
      and source = 'front_desk') then
    raise exception 'FAIL 2: the booking did not keep the tidied name and phone';
  end if;
end $$;
\echo 'PASS 2: a night is booked once; one guest may leave the morning the next arrives'

-- ===== 3. A guest in the room holds it =========================================
select public.check_in(current_setting('test.h')::uuid, pg_temp.room('102'), 'Dayo Bello');
do $$
declare h uuid := current_setting('test.h')::uuid;
        s uuid := (select id from public.stays where room_id = pg_temp.room('102'));
begin
  -- No checkout day: held tonight only.
  begin perform public.book(h, pg_temp.room('102'), 'Efe Okon', null, pg_temp.d(0), pg_temp.d(1));
    raise exception 'FAIL 3: a room with a guest in it was booked for tonight';
  exception when unique_violation then null; end;
  -- Checkout in 3 days: held until then.
  perform public.set_checkout(s, pg_temp.d(3));
  begin perform public.book(h, pg_temp.room('102'), 'Efe Okon', null, pg_temp.d(2), pg_temp.d(4));
    raise exception 'FAIL 3: a night the guest still holds was booked';
  exception when unique_violation then null; end;
  perform set_config('test.b2', public.book(h, pg_temp.room('102'), 'Efe Okon', null,
                                            pg_temp.d(3), pg_temp.d(5))::text, true);
  -- And the guest cannot now stay on into that booking.
  begin perform public.set_checkout(s, pg_temp.d(4));
    raise exception 'FAIL 3: a stay was stretched into the next booking';
  exception when unique_violation then null; end;
  perform public.set_checkout(s, pg_temp.d(2));
end $$;
\echo 'PASS 3: a guest holds the room until their checkout day, and cannot run into a booking'

-- ===== 4. A walk-in cannot take a room booked for tonight ======================
do $$
declare h uuid := current_setting('test.h')::uuid;
begin
  perform set_config('test.b3', public.book(h, pg_temp.room('103'), 'Funmi Ade', '08031112222',
                                            pg_temp.d(0), pg_temp.d(2))::text, true);
  begin perform public.check_in(h, pg_temp.room('103'), 'Walk In');
    raise exception 'FAIL 4: a walk-in took a room booked for tonight';
  exception when unique_violation then null; end;
end $$;
\echo 'PASS 4: a walk-in is refused a room booked for tonight'

-- ===== 5. Check in from the booking ===========================================
do $$
declare
  r record;
begin
  begin perform public.booking_check_in(current_setting('test.b1')::uuid);
    raise exception 'FAIL 5: a booking for another day was checked in';
  exception when invalid_parameter_value then null; end;
  select * into r from public.booking_check_in(current_setting('test.b3')::uuid,
                                               '{"breakfast": {"from": "07:00", "to": "10:00"}}');
  if not exists (
    select 1 from public.stays s join public.guests g on g.id = s.guest_id
    where s.id = r.stay_id and s.room_id = pg_temp.room('103') and s.checked_out_at is null
      and s.expected_checkout = pg_temp.d(2) and g.name = 'Funmi Ade'
      and g.phone = '+2348031112222' and s.meal_times ? 'breakfast'
  ) then
    raise exception 'FAIL 5: the stay did not take the booking''s guest, room and checkout day';
  end if;
  if not exists (select 1 from public.bookings where id = current_setting('test.b3')::uuid
      and status = 'checked_in' and stay_id = r.stay_id) then
    raise exception 'FAIL 5: the booking was not marked checked in';
  end if;
  begin perform public.booking_check_in(current_setting('test.b3')::uuid);
    raise exception 'FAIL 5: a booking was checked in twice';
  exception when invalid_parameter_value then null; end;
  begin perform private.booking_cancel(current_setting('test.b3')::uuid);
    raise exception 'FAIL 5: a booking already checked in was cancelled';
  exception when invalid_parameter_value then null; end;
end $$;
\echo 'PASS 5: Check in from the booking types nothing again, sets the checkout day, once'

-- ===== 6. Change and cancel ===================================================
do $$
declare h uuid := current_setting('test.h')::uuid;
        b uuid := current_setting('test.b1')::uuid;
begin
  -- Room 102 is booked from day 3: moving there clashes.
  begin perform public.booking_change(b, pg_temp.room('102'), 'Ada Obi', null,
                                      pg_temp.d(3), pg_temp.d(6));
    raise exception 'FAIL 6: a booking was moved onto a booked night';
  exception when unique_violation then null; end;
  -- Its own nights do not clash with itself.
  perform public.booking_change(b, pg_temp.room('101'), 'Ada N. Obi', '08031234567',
                                pg_temp.d(4), pg_temp.d(6));
  perform public.booking_change(b, pg_temp.room('104'), 'Ada N. Obi', '08031234567',
                                pg_temp.d(4), pg_temp.d(6));
  if not exists (select 1 from public.bookings where id = b and room_id = pg_temp.room('104')
      and arrives_on = pg_temp.d(4) and guest_name = 'Ada N. Obi') then
    raise exception 'FAIL 6: the change was not kept';
  end if;
  perform private.booking_cancel(b);
  begin perform public.booking_change(b, pg_temp.room('104'), 'Ada Obi', null,
                                      pg_temp.d(4), pg_temp.d(6));
    raise exception 'FAIL 6: a cancelled booking was changed';
  exception when invalid_parameter_value then null; end;
  -- Cancelled frees the nights.
  perform public.book(h, pg_temp.room('104'), 'Gbenga Ola', null, pg_temp.d(4), pg_temp.d(6));
end $$;
\echo 'PASS 6: change by the same rules, cancel frees the nights, a cancelled booking stays put'

-- ===== 7. The rooms that can be had ===========================================
do $$
declare h uuid := current_setting('test.h')::uuid;
        free uuid[];
begin
  select array_agg(room_id) into free from public.rooms_free(h, pg_temp.d(0), pg_temp.d(1));
  -- 101 is booked from day 1; 102 and 103 have guests; 104 is free; 199 is out of use.
  if not (pg_temp.room('101') = any(free)) or pg_temp.room('102') = any(free)
     or pg_temp.room('103') = any(free) or not (pg_temp.room('104') = any(free))
     or pg_temp.room('199') = any(free) then
    raise exception 'FAIL 7: tonight''s free rooms are wrong';
  end if;
  select array_agg(room_id) into free from public.rooms_free(h, pg_temp.d(1), pg_temp.d(2));
  if pg_temp.room('101') = any(free) then
    raise exception 'FAIL 7: a booked room was offered';
  end if;
end $$;
\echo 'PASS 7: a booked or occupied room is not offered for those days'

-- ===== 8. Who may ==============================================================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000073"}';
do $$
declare h uuid := current_setting('test.h')::uuid;
begin
  begin perform public.book(h, pg_temp.room('104'), 'Kitchen Guest', null, pg_temp.d(9), pg_temp.d(10));
    raise exception 'FAIL 8: kitchen made a booking';
  exception when insufficient_privilege then null; end;
  begin perform private.booking_cancel(current_setting('test.b2')::uuid);
    raise exception 'FAIL 8: kitchen cancelled a booking';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.bookings) then
    raise exception 'FAIL 8: kitchen sees bookings, which name guests';
  end if;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000081"}';
do $$
begin
  if exists (select 1 from public.bookings where venue_id = current_setting('test.h')::uuid) then
    raise exception 'FAIL 8: another venue sees these bookings';
  end if;
  begin perform private.booking_cancel(current_setting('test.b2')::uuid);
    raise exception 'FAIL 8: another venue cancelled a booking here';
  exception when invalid_parameter_value then null; end;
  begin perform public.rooms_free(current_setting('test.h')::uuid, pg_temp.d(0), pg_temp.d(1));
    raise exception 'FAIL 8: another venue asked which rooms are free here';
  exception when insufficient_privilege then null; end;
  begin perform public.book(current_setting('test.h')::uuid, pg_temp.room('104'), 'Outsider', null,
                            pg_temp.d(9), pg_temp.d(10));
    raise exception 'FAIL 8: another venue booked a room here';
  exception when insufficient_privilege then null; end;
end $$;
-- Nobody writes the table directly.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000071"}';
do $$
begin
  update public.bookings set status = 'cancelled' where id = current_setting('test.b2')::uuid;
  raise exception 'FAIL 8: a booking was changed around the doors';
exception when insufficient_privilege then null;
end $$;
reset role;
set local role anon;
do $$
begin
  perform public.book(current_setting('test.h')::uuid, null, 'Anon', null, current_date + 1, current_date + 2);
  raise exception 'FAIL 8: somebody signed out made a booking';
exception when insufficient_privilege then null;
end $$;
reset role;
\echo 'PASS 8: the desk books; kitchen and other venues neither book nor see; nobody goes around the doors'

-- ===== 9. The log names the booking, never the guest ==========================
do $$
begin
  if (select count(*) from public.activity_log where venue_id = current_setting('test.h')::uuid
      and action in ('booking_made', 'booking_changed', 'booking_cancelled', 'booking_checked_in')) < 8 then
    raise exception 'FAIL 9: booking steps were not logged';
  end if;
  if exists (select 1 from public.activity_log
      where record_id like '%Obi%' or record_id like '%+234%') then
    raise exception 'FAIL 9: the log names a guest';
  end if;
end $$;
\echo 'PASS 9: every booking step is logged by record, never by name'

rollback;
