-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- outside_hotels.sql: a hotel and a restaurant that are NOT the tests' own,
-- full of everyday rows, planted before the second run of every test.
--
-- Why: the testing database and the live ones hold real venues. A test that
-- counts or looks up rows without naming its own venue passes on an empty
-- database and breaks on a real one (found 2026-12-15, when the testing
-- database got its first hotel). With these planted, such a test fails here
-- first. The names, room numbers, amounts and dish names are the ones the
-- tests themselves use, on purpose.
--
-- How a test names its own venues: they are made inside its transaction, so
-- their created_at is now(). These are dated 2026-01-01.
--
-- Never: run this anywhere but the throwaway local database (db-test.sh).
-- =============================================================================
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000e001', 'outside-owner@example.com'),
  ('00000000-0000-0000-0000-00000000e002', 'outside-desk@example.com'),
  ('00000000-0000-0000-0000-00000000e003', 'outside-gone@example.com');

insert into public.venues (id, name, kind, created_at, created_by) values
  ('00000000-0000-0000-0000-00000000e101', 'Outside Hotel', 'hotel', '2026-01-01', '00000000-0000-0000-0000-00000000e001'),
  ('00000000-0000-0000-0000-00000000e102', 'Outside Kitchen', 'restaurant', '2026-01-01', '00000000-0000-0000-0000-00000000e001');
insert into public.venue_members (venue_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000e101', '00000000-0000-0000-0000-00000000e001', 'admin'),
  ('00000000-0000-0000-0000-00000000e102', '00000000-0000-0000-0000-00000000e001', 'admin');
-- A team: front desk, someone taken off, open and taken invites.
insert into public.venue_members (venue_id, user_id, role, removed_at) values
  ('00000000-0000-0000-0000-00000000e101', '00000000-0000-0000-0000-00000000e002', 'front_desk', null),
  ('00000000-0000-0000-0000-00000000e101', '00000000-0000-0000-0000-00000000e003', 'bar', '2026-01-02');
insert into public.venue_invites (venue_id, email, role, invited_at, accepted_at) values
  ('00000000-0000-0000-0000-00000000e101', 'outside-new@example.com', 'kitchen', now(), null),
  ('00000000-0000-0000-0000-00000000e101', 'outside-desk@example.com', 'front_desk', '2026-01-01', '2026-01-01');

insert into public.room_types (venue_id, name, price_minor, created_at)
select '00000000-0000-0000-0000-00000000e101', n, 5000000, '2026-01-01'
from unnest(array['Standard', 'Deluxe', 'Suite', 'Old type', 'Used type']) n;

insert into public.rooms (venue_id, number, created_at, room_type_id)
select '00000000-0000-0000-0000-00000000e101', n, '2026-01-01',
       (select id from public.room_types where venue_id = '00000000-0000-0000-0000-00000000e101' and name = 'Deluxe')
from unnest(array['101', '102', '103', '104', '105', '109', '110', 'Garden Suite']) n;
insert into public.rooms (venue_id, number, created_at) values
  ('00000000-0000-0000-0000-00000000e102', 'Main hall', '2026-01-01'),
  ('00000000-0000-0000-0000-00000000e102', '101', '2026-01-01');

insert into public.guests (venue_id, name, phone, created_at, last_stay_at) values
  ('00000000-0000-0000-0000-00000000e101', 'Ada Test', '+2348000000001', '2026-01-01', now()),
  ('00000000-0000-0000-0000-00000000e101', 'Ada Obi', '+2348030000001', '2026-01-01', now()),
  ('00000000-0000-0000-0000-00000000e101', 'Obi Test', '+2348000000002', '2026-01-01', now() - interval '3 days');

-- One guest in 101 now, one who left 102 yesterday.
insert into public.stays (venue_id, guest_id, room_id, visit_number, checked_in_at, checked_out_at)
select '00000000-0000-0000-0000-00000000e101', g.id, r.id, 1, now() - interval '2 days', null
from public.guests g, public.rooms r
where g.venue_id = '00000000-0000-0000-0000-00000000e101' and g.name = 'Ada Test'
  and r.venue_id = g.venue_id and r.number = '101';
insert into public.stays (venue_id, guest_id, room_id, visit_number, checked_in_at, checked_out_at)
select '00000000-0000-0000-0000-00000000e101', g.id, r.id, 1, now() - interval '3 days', now() - interval '1 day'
from public.guests g, public.rooms r
where g.venue_id = '00000000-0000-0000-0000-00000000e101' and g.name = 'Obi Test'
  and r.venue_id = g.venue_id and r.number = '102';

insert into public.payments (venue_id, stay_id, amount_minor, method)
select venue_id, id, a, 'cash'
from public.stays, unnest(array[7500000, 1000000]) a
where venue_id = '00000000-0000-0000-0000-00000000e101';

insert into public.opinions (venue_id, room_id, stay_id, mood, note)
select venue_id, room_id, id, 4, 'Outside opinion'
from public.stays where venue_id = '00000000-0000-0000-0000-00000000e101';

insert into public.dishes (venue_id, section, name, price_minor, created_at)
select '00000000-0000-0000-0000-00000000e102', 'Mains', n, 500000, '2026-01-01'
from unnest(array['Zobo', 'Grilled fish', 'Old dish', 'New dish', 'Jollof rice']) n;

insert into public.venue_photos (venue_id, object_key, title, state)
values ('00000000-0000-0000-0000-00000000e101',
        'venues/00000000-0000-0000-0000-00000000e101/00000000-0000-0000-0000-00000000e201',
        'Outside garden', 'ready');

insert into public.service_requests (venue_id, service, note)
values ('00000000-0000-0000-0000-00000000e101', 'booking_website', 'Outside request');

-- A TV paired in room 101.
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at, last_seen_at)
select repeat('e', 64), venue_id, id, now() - interval '5 days', now()
from public.rooms where venue_id = '00000000-0000-0000-0000-00000000e101' and number = '101';

-- One log line of every kind the tests count.
insert into public.activity_log (venue_id, action, amount_minor)
select '00000000-0000-0000-0000-00000000e101', a, null
from unnest(array['venue_created', 'room_added', 'room_archived', 'room_viewed', 'room_type_added',
  'room_price_changed', 'checked_in', 'checked_out', 'tv_paired', 'tv_unpaired', 'dish_added',
  'payment_recorded', 'payment_removed', 'payment_restored', 'payment_deleted', 'dish_deleted',
  'room_deleted', 'room_type_deleted', 'checkout_changed', 'service_asked', 'opinion_dropped',
  'photo_added', 'photo_deleted', 'booking_made', 'booking_changed', 'booking_cancelled',
  'booking_checked_in', 'charge_added', 'charge_removed', 'charge_restored', 'concierge_asked',
  'concierge_done', 'left_owing', 'opinion_attended']) a;
