-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 016_tv_opinions_card.sql: a hotel TV is told to show the Private Opinions
-- card only once the open stay in its own room is 24 hours old; never for an
-- empty room, a fresh stay, another room's stay, or a restaurant. Made up
-- venues only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000c1', 'owner-c@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number)
select current_setting('test.a')::uuid, n from unnest(array['101', '102', '103']) n;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select set_config('test.c', public.create_venue('Cafe C', 'restaurant')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.c')::uuid, 'T1');
reset role;

-- One TV in each room.
set local role service_role;
select set_config('test.k1', (select code from public.tv_start(repeat('1', 64))), true);
select set_config('test.k2', (select code from public.tv_start(repeat('2', 64))), true);
select set_config('test.k3', (select code from public.tv_start(repeat('3', 64))), true);
select set_config('test.k4', (select code from public.tv_start(repeat('4', 64))), true);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), current_setting('test.k1'));
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102'), current_setting('test.k2'));
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '103'), current_setting('test.k3'));
-- 101 and 102 get a guest; 103 stays empty.
select public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), 'Ada Test');
select public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102'), 'Bo Test');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select public.pair_tv(current_setting('test.c')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = 'T1'), current_setting('test.k4'));
reset role;

-- ===== 1. A fresh stay and an empty room: no card ============================
set local role service_role;
do $$
begin
  if (public.tv_show(repeat('1', 64))->>'opinionsDue')::boolean is distinct from false then
    raise exception 'FAIL 1: a stay of a few seconds was asked for an opinion';
  end if;
  if (public.tv_show(repeat('3', 64))->>'opinionsDue')::boolean is distinct from false then
    raise exception 'FAIL 1: an empty room was asked for an opinion';
  end if;
end $$;
reset role;
\echo 'PASS 1: a fresh stay and an empty room get no card'

-- ===== 2. 24 hours on: that room only =========================================
update public.stays set checked_in_at = now() - interval '24 hours 1 minute'
where room_id = (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101');
update public.stays set checked_in_at = now() - interval '23 hours 50 minutes'
where room_id = (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102');
set local role service_role;
do $$
declare shown jsonb;
begin
  shown := public.tv_show(repeat('1', 64));
  if (shown->>'opinionsDue')::boolean is distinct from true then
    raise exception 'FAIL 2: a stay of 24 hours was not asked';
  end if;
  if shown::text like '%Ada%' or shown::text like '%checked_in%' then
    raise exception 'FAIL 2: the TV was sent the guest or the time: %', shown;
  end if;
  if (public.tv_show(repeat('2', 64))->>'opinionsDue')::boolean is distinct from false then
    raise exception 'FAIL 2: a stay under 24 hours was asked';
  end if;
end $$;
reset role;
\echo 'PASS 2: after 24 hours that room alone gets the card, with no name on it'

-- ===== 3. Checked out: no card; a restaurant: never ==========================
update public.stays set checked_out_at = now()
where room_id = (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101');
-- A restaurant has no stays, but put a day old one on its screen anyway, so
-- the test proves the rule and not the missing row.
insert into public.guests (venue_id, name) values (current_setting('test.c')::uuid, 'Cy Test');
insert into public.stays (venue_id, guest_id, room_id, visit_number, checked_in_at)
select g.venue_id, g.id, r.id, 1, now() - interval '2 days'
from public.guests g join public.rooms r on r.venue_id = g.venue_id
where g.venue_id = current_setting('test.c')::uuid;
set local role service_role;
do $$
begin
  if (public.tv_show(repeat('1', 64))->>'opinionsDue')::boolean is distinct from false then
    raise exception 'FAIL 3: a room whose guest left was still asked';
  end if;
  if (public.tv_show(repeat('4', 64))->>'opinionsDue')::boolean is distinct from false then
    raise exception 'FAIL 3: a restaurant screen got the hotel card';
  end if;
end $$;
reset role;
\echo 'PASS 3: no card once the guest has left, and never on a restaurant screen'

rollback;
