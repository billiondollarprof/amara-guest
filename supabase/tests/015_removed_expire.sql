-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 015_removed_expire.sql: Put back works within 30 days and is refused
-- after; the nightly clean up deletes old payments (keeping a log line with
-- the amount) and dishes, deletes rooms and types nothing points at, keeps
-- the rest, and never touches anything removed recently. Made up hotels
-- only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
reset role;

-- Rooms: 101 has a past stay, 102 has nothing, 103 was removed yesterday.
insert into public.room_types (venue_id, name) values
  (current_setting('test.a')::uuid, 'Old type'),
  (current_setting('test.a')::uuid, 'Used type');
insert into public.rooms (venue_id, number, room_type_id)
select current_setting('test.a')::uuid, n,
       case when n = '101' then (select id from public.room_types where venue_id in (select id from public.venues where created_at = now()) and name = 'Used type') end
from unnest(array['101', '102', '103']) n;
insert into public.guests (venue_id, name, phone) values (current_setting('test.a')::uuid, 'Guest A', '+2348030000001');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 1 from public.guests g, public.rooms r
where r.venue_id in (select id from public.venues where created_at = now()) and r.number = '101' and r.venue_id = g.venue_id
  and g.venue_id = current_setting('test.a')::uuid;
insert into public.payments (venue_id, stay_id, amount_minor, method)
select venue_id, id, 7500000, 'cash' from public.stays
where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.a')::uuid;
insert into public.payments (venue_id, stay_id, amount_minor, method)
select venue_id, id, 1000000, 'pos' from public.stays
where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.a')::uuid;
insert into public.dishes (venue_id, section, name) values
  (current_setting('test.a')::uuid, 'Mains', 'Old dish'),
  (current_setting('test.a')::uuid, 'Mains', 'New dish');

-- Removed long ago (40 days) and recently (1 day).
update public.rooms set archived_at = now() - interval '40 days' where venue_id = current_setting('test.a')::uuid and number in ('101', '102');
update public.rooms set archived_at = now() - interval '1 day' where venue_id = current_setting('test.a')::uuid and number = '103';
update public.room_types set archived_at = now() - interval '40 days' where venue_id = current_setting('test.a')::uuid;
update public.payments set archived_at = now() - interval '40 days' where venue_id = current_setting('test.a')::uuid and amount_minor = 7500000;
update public.payments set archived_at = now() - interval '1 day' where venue_id = current_setting('test.a')::uuid and amount_minor = 1000000;
update public.dishes set archived_at = now() - interval '40 days' where venue_id = current_setting('test.a')::uuid and name = 'Old dish';
update public.dishes set archived_at = now() - interval '1 day' where venue_id = current_setting('test.a')::uuid and name = 'New dish';

-- ===== 1. Put back: yes within 30 days, no after ===============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    update public.rooms set archived_at = null where venue_id = current_setting('test.a')::uuid and number = '102';
    raise exception 'FAIL 1: a room removed 40 days ago was put back';
  exception when object_not_in_prerequisite_state then null;
  end;
  begin
    perform public.restore_payment((select id from public.payments where venue_id in (select id from public.venues where created_at = now()) and amount_minor = 7500000));
    raise exception 'FAIL 1: a payment removed 40 days ago was put back';
  exception when object_not_in_prerequisite_state then null;
  end;
  begin
    update public.dishes set archived_at = null where venue_id = current_setting('test.a')::uuid and name = 'Old dish';
    raise exception 'FAIL 1: a dish removed 40 days ago was put back';
  exception when object_not_in_prerequisite_state then null;
  end;
  begin
    update public.room_types set archived_at = null where venue_id = current_setting('test.a')::uuid and name = 'Old type';
    raise exception 'FAIL 1: a room type removed 40 days ago was put back';
  exception when object_not_in_prerequisite_state then null;
  end;
  update public.rooms set archived_at = null where venue_id = current_setting('test.a')::uuid and number = '103';
  if (select archived_at from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '103') is not null then
    raise exception 'FAIL 1: a room removed yesterday could not be put back';
  end if;
  update public.rooms set archived_at = now() - interval '1 day' where venue_id = current_setting('test.a')::uuid and number = '103';
end $$;
reset role;
\echo 'PASS 1: Put back works within 30 days and is refused after'

-- ===== 2. Staff cannot run the clean up ========================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    perform private.purge_removed();
    raise exception 'FAIL 2: staff could run the clean up';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 2: staff cannot run the clean up'

-- ===== 3. The clean up =========================================================
select private.purge_removed();
do $$
begin
  if exists (select 1 from public.payments where venue_id in (select id from public.venues where created_at = now()) and amount_minor = 7500000) then
    raise exception 'FAIL 3: an old removed payment was kept';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'payment_deleted' and amount_minor = 7500000) then
    raise exception 'FAIL 3: the deleted payment left no log line with its amount';
  end if;
  if not exists (select 1 from public.payments where venue_id in (select id from public.venues where created_at = now()) and amount_minor = 1000000) then
    raise exception 'FAIL 3: a payment removed yesterday was deleted';
  end if;
  if exists (select 1 from public.dishes where venue_id in (select id from public.venues where created_at = now()) and name = 'Old dish')
     or not exists (select 1 from public.dishes where venue_id in (select id from public.venues where created_at = now()) and name = 'New dish') then
    raise exception 'FAIL 3: dishes were not cleaned up by age';
  end if;
  if exists (select 1 from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102') then
    raise exception 'FAIL 3: an old room nothing points at was kept';
  end if;
  if not exists (select 1 from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101') then
    raise exception 'FAIL 3: a room with a past stay was deleted';
  end if;
  if not exists (select 1 from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '103') then
    raise exception 'FAIL 3: a room removed yesterday was deleted';
  end if;
  if exists (select 1 from public.room_types where venue_id in (select id from public.venues where created_at = now()) and name = 'Old type') then
    raise exception 'FAIL 3: an old type no room uses was kept';
  end if;
  if not exists (select 1 from public.room_types where venue_id in (select id from public.venues where created_at = now()) and name = 'Used type') then
    raise exception 'FAIL 3: a type a room uses was deleted';
  end if;
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action in ('dish_deleted', 'room_deleted', 'room_type_deleted'))
     is distinct from 3::bigint then
    raise exception 'FAIL 3: each deletion was not logged once';
  end if;
end $$;
\echo 'PASS 3: the clean up deletes only what is old and safe, and logs it'

-- ===== 4. Running it twice changes nothing more ================================
select private.purge_removed();
do $$
begin
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action like '%_deleted') is distinct from 4::bigint then
    raise exception 'FAIL 4: a second run logged again';
  end if;
end $$;
\echo 'PASS 4: running the clean up twice changes nothing more'

rollback;
