-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214150000_payments.sql: payments, the expected checkout and
-- the price a night go. Never on a database with real venues: payments go.
drop function public.record_payment(uuid, bigint, text, text, text);
drop function public.set_checkout(uuid, date);
drop function private.record_payment(uuid, bigint, text, text, text);
drop function private.set_checkout(uuid, date);
drop table public.payments;
alter table public.stays drop constraint stays_id_venue_unique;
drop trigger stays_take_price on public.stays;
drop function private.stays_take_price();
alter table public.stays drop column night_price_minor, drop column expected_checkout;
