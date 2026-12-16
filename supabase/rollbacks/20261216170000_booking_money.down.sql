-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216170000_booking_money.sql: no booking rule, no money on a
-- booking, no refunds, no release or transfer.
-- Careful: money taken on a booking that never checked in has nowhere to
-- live without the booking_id column, so those payment rows go, and
-- released bookings become cancelled ones. Only for an emergency, and
-- never on live without Anthony's yes.

drop function public.booking_release(uuid, text, bigint, text, text);
drop function private.booking_release(uuid, text, bigint, text, text);
drop function public.booking_transfer(uuid, text, text, jsonb, bigint, text);
drop function private.booking_transfer(uuid, text, text, jsonb, bigint, text);
drop function public.booking_arrive(uuid, jsonb, bigint, text);
drop function private.booking_arrive(uuid, jsonb, bigint, text);
drop function public.check_in_paid(uuid, uuid, text, text, jsonb, bigint, text);
drop function private.check_in_paid(uuid, uuid, text, text, jsonb, bigint, text);
drop function public.booking_pay(uuid, bigint, text);
drop function private.booking_pay(uuid, bigint, text);
drop function public.booking_states(uuid);
drop function private.booking_states(uuid);
drop function private.booking_money(uuid);
drop function public.set_booking_rule(uuid, text);
drop function private.set_booking_rule(uuid, text);

alter table public.bookings drop constraint bookings_released_check;
update public.bookings set status = 'cancelled', cancelled_at = coalesce(released_at, now())
where status = 'released';
alter table public.bookings
  drop column release_reason, drop column released_by, drop column released_at;
alter table public.bookings drop constraint bookings_status_check;
alter table public.bookings
  add constraint bookings_status_check check (status in ('booked', 'checked_in', 'cancelled'));

drop table public.refunds;

delete from public.payments where stay_id is null;
alter table public.payments drop constraint payments_method_check;
update public.payments set method = 'transfer' where method = 'online';
alter table public.payments
  add constraint payments_method_check check (method in ('cash', 'transfer', 'pos', 'card'));
drop index public.payments_booking_idx;
alter table public.payments drop constraint payments_for_something;
alter table public.payments drop constraint payments_booking_fk;
alter table public.payments drop column booking_id;
alter table public.payments alter column stay_id set not null;
alter table public.bookings drop constraint bookings_id_venue_unique;

alter table public.venues drop column booking_payment;
