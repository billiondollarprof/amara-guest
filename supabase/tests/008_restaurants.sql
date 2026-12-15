-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 008_restaurants.sql: a restaurant's menu and settings, and what its TV is
-- shown. Made up restaurants only; rolled back at the end.
-- (Hotel A cannot see or change hotel B's dishes: 001_isolation covers it.)
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Bistro A', 'restaurant')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, 'Main hall');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '101');
reset role;
insert into public.venue_members (venue_id, user_id, role)
values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');

-- ===== 1. The settings start at 1 hour and naira ==============================
do $$
declare v public.venues;
begin
  select * into v from public.venues where id = current_setting('test.a')::uuid;
  if v.thank_you_minutes <> 60 or v.currency <> 'NGN' then
    raise exception 'FAIL 1: defaults are % %', v.thank_you_minutes, v.currency;
  end if;
end $$;
\echo 'PASS 1: the thank-you starts at every hour, prices in naira'

-- ===== 2. The owner sets the interval; nonsense is refused ====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
update public.venues set thank_you_minutes = 120 where id = current_setting('test.a')::uuid;
do $$
begin
  begin
    update public.venues set thank_you_minutes = 5 where id = current_setting('test.a')::uuid;
    raise exception 'FAIL 2: every 5 minutes was taken';
  exception when check_violation then null;
  end;
  begin
    update public.venues set currency = 'naira' where id = current_setting('test.a')::uuid;
    raise exception 'FAIL 2: a bad currency was taken';
  exception when check_violation then null;
  end;
end $$;
reset role;
do $$
begin
  if (select thank_you_minutes from public.venues where id = current_setting('test.a')::uuid) <> 120 then
    raise exception 'FAIL 2: the owner could not set every 2 hours';
  end if;
end $$;
\echo 'PASS 2: the owner sets the thank-you interval; 5 minutes and junk are refused'

-- ===== 3. The owner builds the menu; it is tidied and logged ==================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
insert into public.dishes (venue_id, section, name, price_minor, note, sort_order) values
  (current_setting('test.a')::uuid, '  Soups ', ' Pepper   soup ', 450000, '  Catfish  ', 1),
  (current_setting('test.a')::uuid, 'Mains', 'Jollof rice', 600000, null, 1),
  (current_setting('test.a')::uuid, 'Mains', 'Grilled fish', null, '', 2),
  (current_setting('test.a')::uuid, 'Drinks', 'Zobo', 150000, null, 1);
reset role;
do $$
declare d public.dishes;
begin
  select * into d from public.dishes where venue_id in (select id from public.venues where created_at = now()) and name = 'Pepper soup';
  if d.id is null or d.section <> 'Soups' or d.note <> 'Catfish' then
    raise exception 'FAIL 3: not tidied: [%] [%] [%]', d.section, d.name, d.note;
  end if;
  if (select note from public.dishes where venue_id in (select id from public.venues where created_at = now()) and name = 'Grilled fish') is not null then
    raise exception 'FAIL 3: an empty note was kept';
  end if;
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'dish_added'
      and venue_id = current_setting('test.a')::uuid) <> 4 then
    raise exception 'FAIL 3: dishes were not logged';
  end if;
  if exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action like 'dish%'
      and (coalesce(record_id, '') ilike '%jollof%')) then
    raise exception 'FAIL 3: a dish name reached the log';
  end if;
end $$;
\echo 'PASS 3: the owner adds dishes; spaces tidied, every add logged'

-- ===== 4. Front desk reads the menu but cannot change it =====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
declare n integer;
begin
  select count(*) into n from public.dishes where venue_id in (select id from public.venues where created_at = now());
  if n <> 4 then raise exception 'FAIL 4: front desk sees % dishes', n; end if;
  update public.dishes set price_minor = 1 where name = 'Zobo';
  if found then raise exception 'FAIL 4: front desk changed a price'; end if;
  begin
    insert into public.dishes (venue_id, section, name) values (current_setting('test.a')::uuid, 'Mains', 'Sneaky');
    raise exception 'FAIL 4: front desk added a dish';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 4: front desk reads the menu, cannot change it'

-- ===== 5. No delete, no moving, no bad prices =================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    delete from public.dishes where venue_id in (select id from public.venues where created_at = now()) and name = 'Zobo';
    raise exception 'FAIL 5: a dish was deleted';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.dishes set venue_id = current_setting('test.b')::uuid where name = 'Zobo';
    raise exception 'FAIL 5: a dish moved venue';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.dishes set price_minor = -100 where name = 'Zobo';
    raise exception 'FAIL 5: a price below zero was taken';
  exception when check_violation then null;
  end;
  begin
    insert into public.dishes (venue_id, section, name) values (current_setting('test.a')::uuid, '  ', 'No section');
    raise exception 'FAIL 5: a blank section was taken';
  exception when check_violation then null;
  end;
end $$;
-- Sold out, and removed (archived).
update public.dishes set sold_out = true where name = 'Zobo';
update public.dishes set archived_at = now() where name = 'Grilled fish';
reset role;
\echo 'PASS 5: dishes are never deleted or moved; bad prices and blank sections refused'

-- ===== 6. The TV sees its own menu, in order, without sold out or removed =====
-- Pair a made up TV to the main hall, and one to hotel B's room 101.
set local role service_role;
select set_config('test.c1', (select code from public.tv_start(repeat('1', 64))), true);
select set_config('test.c2', (select code from public.tv_start(repeat('2', 64))), true);
select public.tv_start(repeat('3', 64));
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = 'Main hall'), current_setting('test.c1'));
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.pair_tv(current_setting('test.b')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), current_setting('test.c2'));
reset role;
do $$
begin
  if has_function_privilege('authenticated', 'public.tv_show(text)', 'execute')
     or has_function_privilege('anon', 'public.tv_show(text)', 'execute')
     or has_function_privilege('authenticated', 'private.tv_show(text)', 'execute') then
    raise exception 'FAIL 6: staff or the public can run tv_show';
  end if;
end $$;
set local role service_role;
do $$
declare s jsonb; names text;
begin
  s := public.tv_show(repeat('1', 64));
  if s->>'kind' <> 'restaurant' or (s->>'thankYouMinutes')::int <> 120 or s->>'currency' <> 'NGN' then
    raise exception 'FAIL 6: wrong settings %', s;
  end if;
  select string_agg(d->>'name', ',') into names from jsonb_array_elements(s->'dishes') d;
  if names <> 'Jollof rice,Pepper soup' then
    raise exception 'FAIL 6: the TV got dishes %', names;
  end if;
  if (s->'dishes'->0->>'priceMinor')::bigint <> 600000 then
    raise exception 'FAIL 6: the price did not reach the TV';
  end if;
  -- Hotel B's TV: a hotel, no dishes, nothing of bistro A's.
  s := public.tv_show(repeat('2', 64));
  if s->>'kind' <> 'hotel' or jsonb_array_length(s->'dishes') <> 0 then
    raise exception 'FAIL 6: hotel B''s TV got %', s;
  end if;
  if public.tv_show(repeat('3', 64)) is not null or public.tv_show(repeat('9', 64)) is not null then
    raise exception 'FAIL 6: an unpaired or unknown TV got an answer';
  end if;
end $$;
reset role;
\echo 'PASS 6: a TV gets only its own menu, in order, without sold out or removed dishes'

rollback;
