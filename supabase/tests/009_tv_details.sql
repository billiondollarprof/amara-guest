-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 009_tv_details.sql: the details a hotel's TV shows (Wi-Fi, times, the
-- numbers to dial), and the rules on the dial list. Made up hotels only;
-- rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '101');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '201');
update public.venues set wifi_name = 'B-Guest', wifi_password = 'b-secret-test',
  dial_numbers = '[{"number":"9","label":"B desk"}]' where id = current_setting('test.b')::uuid;
reset role;
insert into public.venue_members (venue_id, user_id, role)
values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');

-- ===== 1. A new venue has no numbers; the owner sets them ======================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  if (select dial_numbers from public.venues where id = current_setting('test.a')::uuid) <> '[]'::jsonb then
    raise exception 'FAIL 1: a new venue has dial numbers';
  end if;
end $$;
update public.venues set
  wifi_name = 'A-Guest', wifi_password = 'a-pass-test',
  breakfast_from = '06:30', breakfast_to = '10:30', checkout_time = '12:00',
  dial_numbers = '[{"number":"0","label":"Front Desk"},{"number":"1","label":"Room Service"}]'
where id = current_setting('test.a')::uuid;
reset role;
do $$
begin
  if jsonb_array_length((select dial_numbers from public.venues where id = current_setting('test.a')::uuid)) <> 2 then
    raise exception 'FAIL 1: the owner could not set the dial numbers';
  end if;
end $$;
\echo 'PASS 1: a new venue starts with no numbers; the owner sets them'

-- ===== 2. Junk is refused ======================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare bad text;
begin
  foreach bad in array array[
    '{"number":"0","label":"Desk"}',
    '[{"number":"0"}]',
    '[{"number":"zero","label":"Desk"}]',
    '[{"number":"0","label":"  "}]',
    '[{"number":"0","label":"Desk","extra":"x"}]',
    '[{"number":0,"label":"Desk"}]',
    '[{"number":"123456789","label":"Desk"}]',
    '[1,2,3]',
    (select jsonb_agg(jsonb_build_object('number', i::text, 'label', 'Line ' || i))::text
       from generate_series(1, 7) i)
  ] loop
    begin
      update public.venues set dial_numbers = bad::jsonb where id = current_setting('test.a')::uuid;
      raise exception 'FAIL 2: % was taken', bad;
    exception when check_violation then null;
    end;
  end loop;
end $$;
reset role;
\echo 'PASS 2: a list that is not up to 6 short numbers and labels is refused'

-- ===== 3. Front desk cannot change them ========================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
update public.venues set dial_numbers = '[]' where id = current_setting('test.a')::uuid;
reset role;
do $$
begin
  if jsonb_array_length((select dial_numbers from public.venues where id = current_setting('test.a')::uuid)) <> 2 then
    raise exception 'FAIL 3: front desk changed the dial numbers';
  end if;
end $$;
\echo 'PASS 3: front desk cannot change the dial numbers'

-- ===== 4. The TV gets its own venue's details, and nobody else's ===============
set local role service_role;
select set_config('test.c1', (select code from public.tv_start(repeat('1', 64))), true);
select public.tv_start(repeat('3', 64));
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), current_setting('test.c1'));
reset role;
set local role service_role;
do $$
declare d jsonb;
begin
  d := public.tv_show(repeat('1', 64))->'details';
  if d->>'wifiName' <> 'A-Guest' or d->>'wifiPassword' <> 'a-pass-test'
     or d->>'breakfastFrom' <> '06:30' or d->>'breakfastTo' <> '10:30'
     or d->>'checkoutTime' <> '12:00' or d->'dial'->0->>'label' <> 'Front Desk' then
    raise exception 'FAIL 4: the TV got %', d;
  end if;
  if d::text like '%B-Guest%' or d::text like '%b-secret%' or d::text like '%B desk%' then
    raise exception 'FAIL 4: hotel A''s TV saw hotel B''s details';
  end if;
  if public.tv_show(repeat('3', 64)) is not null then
    raise exception 'FAIL 4: an unpaired TV got details';
  end if;
end $$;
reset role;
\echo 'PASS 4: a TV gets only its own venue''s details'

rollback;
