-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 017_opinions.sql: Private Opinions. Each stay and screen has its own
-- code; only the Worker can drop an opinion; one per hotel stay; a
-- restaurant screen takes many but not a flood; notes are tidied; the TV
-- stops asking once answered; staff read only their own venue's. Made up
-- venues only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara'),
  ('00000000-0000-0000-0000-0000000000c1', 'owner-c@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number)
select current_setting('test.a')::uuid, n from unnest(array['101', '102', '103']) n;
select public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), 'Ada Test', '+2348030000001');
select public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '102'), 'Bo Test');
select public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '103'), 'Cy Test');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select set_config('test.c', public.create_venue('Cafe C', 'restaurant')::text, true);
insert into public.rooms (venue_id, number) values
  (current_setting('test.c')::uuid, 'T1'), (current_setting('test.c')::uuid, 'T2');
reset role;
insert into public.venue_members (venue_id, user_id, role)
values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');
select set_config('test.s101', (select s.opinion_code from public.stays s join public.rooms r on r.id = s.room_id where r.venue_id in (select id from public.venues where created_at = now()) and r.number = '101'), true);
select set_config('test.s102', (select s.opinion_code from public.stays s join public.rooms r on r.id = s.room_id where r.venue_id in (select id from public.venues where created_at = now()) and r.number = '102'), true);
select set_config('test.s103', (select s.opinion_code from public.stays s join public.rooms r on r.id = s.room_id where r.venue_id in (select id from public.venues where created_at = now()) and r.number = '103'), true);
select set_config('test.t1', (select opinion_code from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = 'T1'), true);
select set_config('test.t2', (select opinion_code from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = 'T2'), true);
select set_config('test.r101', (select opinion_code from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), true);

-- ===== 1. Every stay and room has its own long code; staff cannot set it ======
do $$
begin
  if exists (select 1 from public.stays where venue_id in (select id from public.venues where created_at = now()) and opinion_code !~ '^[0-9a-f]{32}$')
     or exists (select 1 from public.rooms where venue_id in (select id from public.venues where created_at = now()) and opinion_code !~ '^[0-9a-f]{32}$') then
    raise exception 'FAIL 1: a code is not 32 random hex characters';
  end if;
  if (select count(distinct opinion_code) from public.stays where venue_id in (select id from public.venues where created_at = now())) <> (select count(*) from public.stays where venue_id in (select id from public.venues where created_at = now()))
     or (select count(distinct opinion_code) from public.rooms where venue_id in (select id from public.venues where created_at = now())) <> (select count(*) from public.rooms where venue_id in (select id from public.venues where created_at = now())) then
    raise exception 'FAIL 1: two rows share a code';
  end if;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    update public.rooms set opinion_code = 'mine' where venue_id in (select id from public.venues where created_at = now()) and number = '101';
    raise exception 'FAIL 1: the owner changed a room''s code';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.stays set opinion_code = 'mine';
    raise exception 'FAIL 1: the owner changed a stay''s code';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 1: every stay and room has its own code, and staff cannot set it'

-- ===== 2. Only the Worker can drop or look up; nobody writes directly =========
do $$
declare who text;
begin
  foreach who in array array['anon', 'authenticated'] loop
    execute format('set local role %I', who);
    perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
    begin
      perform public.opinion_drop(current_setting('test.s101'), 5, 'x');
      raise exception 'FAIL 2: % dropped an opinion', who;
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.opinion_where(current_setting('test.s101'));
      raise exception 'FAIL 2: % looked up a code', who;
    exception when insufficient_privilege then null;
    end;
    begin
      insert into public.opinions (venue_id, room_id, mood)
      values (current_setting('test.a')::uuid, (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), 5);
      raise exception 'FAIL 2: % wrote an opinion directly', who;
    exception when insufficient_privilege then null;
    end;
    reset role;
  end loop;
end $$;
\echo 'PASS 2: only the Worker can look up a code or drop an opinion'

-- ===== 3. A hotel stay: where, drop, once only, tidy notes ===================
set local role service_role;
do $$
declare w jsonb; long text := repeat('é', 1500);
begin
  w := public.opinion_where(current_setting('test.s101'));
  if w->>'venue' <> 'Hotel A' or w->>'kind' <> 'hotel' or (w->>'already')::boolean then
    raise exception 'FAIL 3: where gave %', w;
  end if;
  if w::text ~ 'Ada|2348' then raise exception 'FAIL 3: the guest reached the page: %', w; end if;
  foreach w in array array['0', '6']::jsonb[] loop
    if public.opinion_drop(current_setting('test.s101'), (w #>> '{}')::int, null) <> 'bad' then
      raise exception 'FAIL 3: mood % was taken', w;
    end if;
  end loop;
  if public.opinion_drop(current_setting('test.s101'), null, null) <> 'bad' then
    raise exception 'FAIL 3: no mood was taken';
  end if;
  if public.opinion_drop(current_setting('test.s101'), 2, E'  The\tshower\n\nwas  cold  ') <> 'ok' then
    raise exception 'FAIL 3: a fair opinion was refused';
  end if;
  if public.opinion_drop(current_setting('test.s101'), 5, 'again') <> 'already' then
    raise exception 'FAIL 3: a second opinion for one stay was taken';
  end if;
  if not (public.opinion_where(current_setting('test.s101'))->>'already')::boolean then
    raise exception 'FAIL 3: where did not say already';
  end if;
  perform public.opinion_drop(current_setting('test.s102'), 4, long);
  perform public.opinion_drop(current_setting('test.s103'), 5, E'   \n  ');
end $$;
reset role;
do $$
begin
  if (select count(*) from public.opinions where venue_id in (select id from public.venues where created_at = now())) <> 3 then
    raise exception 'FAIL 3: % opinions, not 3', (select count(*) from public.opinions where venue_id in (select id from public.venues where created_at = now()));
  end if;
  if (select note from public.opinions where venue_id in (select id from public.venues where created_at = now()) and mood = 2) <> 'The shower was cold' then
    raise exception 'FAIL 3: the note was not tidied: %', (select note from public.opinions where venue_id in (select id from public.venues where created_at = now()) and mood = 2);
  end if;
  if (select char_length(note) from public.opinions where venue_id in (select id from public.venues where created_at = now()) and mood = 4) <> 1000 then
    raise exception 'FAIL 3: a long note was not cut to 1000';
  end if;
  if (select note from public.opinions where venue_id in (select id from public.venues where created_at = now()) and mood = 5) is not null then
    raise exception 'FAIL 3: a blank note was kept';
  end if;
end $$;
\echo 'PASS 3: a stay drops one opinion; junk moods refused; notes tidied'

-- ===== 4. Old, wrong and other codes lead nowhere =============================
update public.stays set checked_out_at = now() - interval '8 days',
  checked_in_at = now() - interval '9 days'
where opinion_code = current_setting('test.s103');
set local role service_role;
do $$
begin
  if public.opinion_where('0123456789abcdef0123456789abcdef') is not null
     or public.opinion_drop('0123456789abcdef0123456789abcdef', 5, null) <> 'unknown' then
    raise exception 'FAIL 4: a made up code led somewhere';
  end if;
  if public.opinion_where(current_setting('test.r101')) is not null
     or public.opinion_drop(current_setting('test.r101'), 5, null) <> 'unknown' then
    raise exception 'FAIL 4: a hotel room''s own code took an opinion';
  end if;
  if public.opinion_where(current_setting('test.s103')) is not null
     or public.opinion_drop(current_setting('test.s103'), 1, null) <> 'unknown' then
    raise exception 'FAIL 4: a stay that ended 8 days ago is still open';
  end if;
  if public.opinion_where('') is not null or public.opinion_where(null) is not null then
    raise exception 'FAIL 4: an empty code led somewhere';
  end if;
end $$;
reset role;
-- 2 days after checkout is still fine.
update public.stays set checked_out_at = now() - interval '2 days',
  checked_in_at = now() - interval '3 days'
where opinion_code = current_setting('test.s102');
set local role service_role;
do $$
begin
  if public.opinion_where(current_setting('test.s102')) is null then
    raise exception 'FAIL 4: a stay that ended 2 days ago was closed';
  end if;
end $$;
reset role;
\echo 'PASS 4: unknown codes, room codes and stays over 7 days gone lead nowhere'

-- ===== 5. A restaurant screen: many, but not a flood ==========================
set local role service_role;
do $$
declare i int;
begin
  if public.opinion_where(current_setting('test.t1'))->>'kind' <> 'restaurant' then
    raise exception 'FAIL 5: a screen code did not lead to the restaurant';
  end if;
  for i in 1..30 loop
    if public.opinion_drop(current_setting('test.t1'), 5, null) <> 'ok' then
      raise exception 'FAIL 5: diner % was refused', i;
    end if;
  end loop;
  if public.opinion_drop(current_setting('test.t1'), 5, null) <> 'busy' then
    raise exception 'FAIL 5: a 31st in an hour was taken';
  end if;
  if public.opinion_drop(current_setting('test.t2'), 3, null) <> 'ok' then
    raise exception 'FAIL 5: a full screen blocked the next table';
  end if;
end $$;
reset role;
update public.rooms set archived_at = now() where venue_id in (select id from public.venues where created_at = now()) and number = 'T2';
set local role service_role;
do $$
begin
  if public.opinion_drop(current_setting('test.t2'), 3, null) <> 'unknown' then
    raise exception 'FAIL 5: a removed screen took an opinion';
  end if;
end $$;
reset role;
\echo 'PASS 5: a screen takes 30 an hour, others carry on, a removed one takes none'

-- ===== 6. Logged, naming the record only ======================================
do $$
begin
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'opinion_dropped') <> 34 then
    raise exception 'FAIL 6: % log lines, not 34',
      (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'opinion_dropped');
  end if;
  if exists (select 1 from public.activity_log l where l.venue_id in (select id from public.venues where created_at = now()) and l.action = 'opinion_dropped'
             and not exists (select 1 from public.opinions o where o.venue_id in (select id from public.venues where created_at = now()) and o.id::text = l.record_id)) then
    raise exception 'FAIL 6: a log line names no opinion';
  end if;
end $$;
\echo 'PASS 6: every opinion is logged by its record'

-- ===== 7. Staff read their own venue's only, and cannot change them ============
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  if (select count(*) from public.opinions where venue_id in (select id from public.venues where created_at = now())) <> 3 then
    raise exception 'FAIL 7: front desk saw % opinions, not their 3', (select count(*) from public.opinions where venue_id in (select id from public.venues where created_at = now()));
  end if;
  begin
    update public.opinions set mood = 5;
    raise exception 'FAIL 7: staff changed an opinion';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.opinions where venue_id in (select id from public.venues where created_at = now());
    raise exception 'FAIL 7: staff deleted an opinion';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
do $$
begin
  if (select count(*) from public.opinions where venue_id in (select id from public.venues where created_at = now())) <> 0 then
    raise exception 'FAIL 7: another hotel saw Hotel A''s opinions';
  end if;
end $$;
reset role;
\echo 'PASS 7: staff read their own venue''s opinions only, and cannot change them'

-- ===== 8. The TV: the code while asking, nothing once answered ================
set local role service_role;
select set_config('test.k1', (select code from public.tv_start(repeat('1', 64))), true);
select set_config('test.k2', (select code from public.tv_start(repeat('2', 64))), true);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), current_setting('test.k1'));
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select public.pair_tv(current_setting('test.c')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = 'T1'), current_setting('test.k2'));
reset role;
update public.stays set checked_in_at = now() - interval '2 days'
where opinion_code = current_setting('test.s101');
set local role service_role;
do $$
declare shown jsonb;
begin
  shown := public.tv_show(repeat('1', 64));
  if (shown->>'opinionsDue')::boolean or shown->>'opinionsCode' is not null then
    raise exception 'FAIL 8: a stay that answered is still asked: %', shown;
  end if;
  shown := public.tv_show(repeat('2', 64));
  if shown->>'opinionsCode' is distinct from current_setting('test.t1') then
    raise exception 'FAIL 8: the restaurant screen did not get its code';
  end if;
end $$;
reset role;
-- A new guest in 101, 24 hours on: asked again, with their own code.
update public.stays set checked_out_at = now() where opinion_code = current_setting('test.s101');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), 'Di Test');
reset role;
update public.stays set checked_in_at = now() - interval '25 hours'
where checked_out_at is null and room_id = (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101');
set local role service_role;
do $$
declare shown jsonb;
begin
  shown := public.tv_show(repeat('1', 64));
  if not (shown->>'opinionsDue')::boolean
     or shown->>'opinionsCode' !~ '^[0-9a-f]{32}$'
     or shown->>'opinionsCode' = current_setting('test.s101') then
    raise exception 'FAIL 8: the next guest was not asked with a new code: %', shown;
  end if;
end $$;
reset role;
\echo 'PASS 8: the TV stops asking once answered; the next guest gets a new code'

rollback;
