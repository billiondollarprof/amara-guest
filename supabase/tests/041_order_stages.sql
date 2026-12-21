-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 041_order_stages.sql: a guest's order has stages and arrives complete
-- (20261221140000). The kitchen moves it New, In progress, Ready, forward
-- only; marks a dish "Can't supply"; and Served charges what the guest
-- ordered less the cant dishes, whatever counts the screen sends. Housekeeping
-- and another hotel can do none of it. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000041a1', 'admin-o@test.amara'),
  ('00000000-0000-0000-0000-0000000041a2', 'house-o@test.amara'),
  ('00000000-0000-0000-0000-0000000041a3', 'kitchen-o@test.amara'),
  ('00000000-0000-0000-0000-0000000041a5', 'admin-p@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000041a1"}';
select set_config('test.o', public.create_venue('Hotel O')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000041a5"}';
select set_config('test.p', public.create_venue('Hotel P')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.o')::uuid, '00000000-0000-0000-0000-0000000041a2', 'housekeeping'),
  (current_setting('test.o')::uuid, '00000000-0000-0000-0000-0000000041a3', 'kitchen');
insert into public.rooms (venue_id, number) values (current_setting('test.o')::uuid, '701');
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
select repeat('e1', 32), venue_id, id, now() from public.rooms
where venue_id = current_setting('test.o')::uuid;
insert into public.guests (venue_id, name, phone)
values (current_setting('test.o')::uuid, 'Guest O', '+2348030000411');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 1 from public.guests g join public.rooms r on r.venue_id = g.venue_id
where g.venue_id = current_setting('test.o')::uuid;
insert into public.dishes (venue_id, section, name, price_minor) values
  (current_setting('test.o')::uuid, 'Mains', 'Jollof rice', 450000),
  (current_setting('test.o')::uuid, 'Mains', 'Suya', 300000);
select set_config('test.j', id::text, true) from public.dishes where name = 'Jollof rice'
  and venue_id = current_setting('test.o')::uuid;
select set_config('test.s', id::text, true) from public.dishes where name = 'Suya'
  and venue_id = current_setting('test.o')::uuid;

-- The guest orders 2 jollof and 1 suya from the TV.
set local role service_role;
select public.tv_order(repeat('e1', 32), jsonb_build_array(
  jsonb_build_object('dish', current_setting('test.j'), 'qty', 2),
  jsonb_build_object('dish', current_setting('test.s'), 'qty', 1)));
reset role;
select set_config('test.q', id::text, true) from public.concierge_requests
where venue_id = current_setting('test.o')::uuid and kind = 'room_service';

-- ===== 1. Stages go forward, by the right job only ============================
do $$
begin
  if (select stage from public.concierge_requests where id = current_setting('test.q')::uuid)
     <> 'new' then raise exception 'FAIL 1: an order does not start New'; end if;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000041a2"}';
do $$
begin
  begin
    perform public.request_stage(current_setting('test.q')::uuid, 'in_progress');
    raise exception 'FAIL 1: housekeeping moved a kitchen order';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000041a5"}';
do $$
begin
  begin
    perform public.request_stage(current_setting('test.q')::uuid, 'in_progress');
    raise exception 'FAIL 1: another hotel moved an order';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000041a3"}';
select public.request_stage(current_setting('test.q')::uuid, 'in_progress');
do $$
begin
  begin
    perform public.request_stage(current_setting('test.q')::uuid, 'new');
    raise exception 'FAIL 1: an order went back to New';
  exception when invalid_parameter_value then null; end;
end $$;
select public.request_stage(current_setting('test.q')::uuid, 'ready');
do $$
begin
  if public.request_stage(current_setting('test.q')::uuid, 'in_progress') <> 'ready' then
    raise exception 'FAIL 1: Ready went back to In progress';
  end if;
end $$;
\echo 'PASS 1: stages go forward only, by the order''s own job'

-- ===== 2. Can't supply: only an ordered dish, by the right job ================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000041a2"}';
do $$
begin
  begin
    perform public.request_cant(current_setting('test.q')::uuid, current_setting('test.s')::uuid, true);
    raise exception 'FAIL 2: housekeeping marked a dish';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000041a3"}';
do $$
begin
  begin
    perform public.request_cant(current_setting('test.q')::uuid, gen_random_uuid(), true);
    raise exception 'FAIL 2: a dish that was not ordered was marked';
  exception when invalid_parameter_value then null; end;
end $$;
select public.request_cant(current_setting('test.q')::uuid, current_setting('test.s')::uuid, true);
\echo 'PASS 2: Can''t supply only for an ordered dish, by the right job'

-- ===== 3. Served charges what was ordered, less cant, ignoring the screen =====
-- The screen sends 20 suya: it is ignored. 2 jollof is charged, suya is not.
select public.request_served(current_setting('test.q')::uuid, jsonb_build_array(
  jsonb_build_object('dish', current_setting('test.s'), 'qty', 20)));
reset role;
do $$
begin
  if (select coalesce(sum(amount_minor), 0) from public.stay_charges
      where venue_id = current_setting('test.o')::uuid) <> 900000 then
    raise exception 'FAIL 3: charged %, not 900000', (select sum(amount_minor) from public.stay_charges
      where venue_id = current_setting('test.o')::uuid);
  end if;
  if not exists (select 1 from public.stay_charges where what = '2 × Jollof rice') then
    raise exception 'FAIL 3: the guest''s own count was not charged';
  end if;
  if exists (select 1 from public.stay_charges where what like '%Suya%') then
    raise exception 'FAIL 3: a cant dish was charged';
  end if;
end $$;
\echo 'PASS 3: served charges the guest''s order less Can''t supply, whatever the screen sends'

-- ===== 4. A served order cannot be moved or marked again ======================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000041a3"}';
do $$
begin
  begin
    perform public.request_cant(current_setting('test.q')::uuid, current_setting('test.s')::uuid, false);
    raise exception 'FAIL 4: a served order was changed';
  exception when invalid_parameter_value then null; end;
end $$;
\echo 'PASS 4: a served order stays as it was'

reset role;
rollback;
