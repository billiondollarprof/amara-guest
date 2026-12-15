-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 011_room_types.sql: room types with one price a night, set by admin access
-- only, and rooms of the venue's own types. Made up hotels only; rolled
-- back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a3', 'super-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '101');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.room_types (venue_id, name, price_minor)
values (current_setting('test.b')::uuid, 'Suite', 9000000);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a3', 'supervisor');
-- This supervisor has been given admin access (20261215050000_jobs_access).
update public.venue_members set admin_access = true
where user_id = '00000000-0000-0000-0000-0000000000a3' and venue_id = current_setting('test.a')::uuid;

-- ===== 1. The owner adds types; names are tidied; every add is logged ==========
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
insert into public.room_types (venue_id, name, price_minor) values
  (current_setting('test.a')::uuid, '  Standard   room ', 4500000),
  (current_setting('test.a')::uuid, 'Suite', null);
reset role;
do $$
begin
  if not exists (select 1 from public.room_types where venue_id in (select id from public.venues where created_at = now()) and name = 'Standard room' and price_minor = 4500000) then
    raise exception 'FAIL 1: the name was not tidied or the price not kept';
  end if;
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'room_type_added'
      and venue_id = current_setting('test.a')::uuid) is distinct from 2 then
    raise exception 'FAIL 1: adds were not logged';
  end if;
  if (select source from public.room_types where venue_id in (select id from public.venues where created_at = now()) and name = 'Suite' and venue_id = current_setting('test.a')::uuid) is distinct from 'staff' then
    raise exception 'FAIL 1: a typed price is not marked as from staff';
  end if;
end $$;
\echo 'PASS 1: the owner adds room types; names tidied; every add logged'

-- ===== 2. A supervisor sets a price, and the change is logged ==================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
update public.room_types set price_minor = 12000000
where venue_id = current_setting('test.a')::uuid and name = 'Suite';
reset role;
do $$
begin
  if (select price_minor from public.room_types where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.a')::uuid and name = 'Suite') is distinct from 12000000 then
    raise exception 'FAIL 2: the supervisor could not set the price';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'room_price_changed'
      and actor_id = '00000000-0000-0000-0000-0000000000a3') then
    raise exception 'FAIL 2: the price change was not logged';
  end if;
end $$;
\echo 'PASS 2: a supervisor sets a price; the change is logged'

-- ===== 3. Front desk can read the prices but never set them ====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  if (select count(*) from public.room_types where venue_id in (select id from public.venues where created_at = now())) is distinct from 2 then
    raise exception 'FAIL 3: front desk does not see exactly its own two types';
  end if;
  begin
    insert into public.room_types (venue_id, name, price_minor)
    values (current_setting('test.a')::uuid, 'Cheap', 100);
    raise exception 'FAIL 3: front desk added a type';
  exception when insufficient_privilege then null;
  end;
end $$;
update public.room_types set price_minor = 1 where venue_id = current_setting('test.a')::uuid;
reset role;
do $$
begin
  if exists (select 1 from public.room_types where venue_id in (select id from public.venues where created_at = now()) and price_minor = 1) then
    raise exception 'FAIL 3: front desk changed a price';
  end if;
end $$;
\echo 'PASS 3: front desk reads the prices and cannot set them'

-- ===== 4. Junk is refused: a second "suite", a minus price, a blank name =======
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    insert into public.room_types (venue_id, name) values (current_setting('test.a')::uuid, ' suite ');
    raise exception 'FAIL 4: a second Suite was taken';
  exception when unique_violation then null;
  end;
  begin
    insert into public.room_types (venue_id, name, price_minor) values (current_setting('test.a')::uuid, 'Odd', -5);
    raise exception 'FAIL 4: a minus price was taken';
  exception when check_violation then null;
  end;
  begin
    insert into public.room_types (venue_id, name) values (current_setting('test.a')::uuid, '   ');
    raise exception 'FAIL 4: a blank name was taken';
  exception when check_violation then null;
  end;
  begin
    update public.room_types set source = 'api' where venue_id = current_setting('test.a')::uuid;
    raise exception 'FAIL 4: staff set where a price came from';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 4: a repeated name, a minus price, a blank name and a faked source are refused'

-- ===== 5. A room takes its own venue's type, never another's ===================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
update public.rooms set room_type_id = (
  select id from public.room_types where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.a')::uuid and name = 'Suite')
where number = '101';
reset role;
do $$
declare b_type uuid := (select id from public.room_types where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.b')::uuid);
begin
  if (select t.name from public.rooms r join public.room_types t on t.id = r.room_type_id where r.venue_id in (select id from public.venues where created_at = now()) and r.number = '101') is distinct from 'Suite' then
    raise exception 'FAIL 5: the room did not take its type';
  end if;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
  begin
    update public.rooms set room_type_id = b_type where venue_id in (select id from public.venues where created_at = now()) and number = '101';
    raise exception 'FAIL 5: a room took another hotel''s type';
  exception when foreign_key_violation then null;
  end;
  -- Front desk cannot move a room to a cheaper type.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', true);
  update public.rooms set room_type_id = null where venue_id in (select id from public.venues where created_at = now()) and number = '101';
  perform set_config('role', 'postgres', true);
  if (select room_type_id from public.rooms where venue_id = current_setting('test.a')::uuid and number = '101') is null then
    raise exception 'FAIL 5: front desk changed a room''s type';
  end if;
end $$;
reset role;
\echo 'PASS 5: a room takes its own venue''s type; never another''s; not front desk'

-- ===== 6. Types are never deleted ==============================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    delete from public.room_types where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.a')::uuid;
    raise exception 'FAIL 6: the owner deleted a type';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 6: room types are archived, never deleted'

rollback;
