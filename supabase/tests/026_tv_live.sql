-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 026_tv_live.sql: which venue a live line belongs to (20261215190000_tv_live,
-- BUILD 3.3). Only the Worker asks; a TV's line joins its own venue only; an
-- unpaired or unknown TV gets nothing; only someone who works at a venue, and
-- is not taken off, may nudge it; only a working booking key names its
-- venue. Made up people and TVs; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'owner-l@test.amara'),
  ('00000000-0000-0000-0000-0000000000e2', 'desk-l@test.amara'),
  ('00000000-0000-0000-0000-0000000000e3', 'owner-m@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select set_config('test.l', public.create_venue('Hotel L')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3"}';
select set_config('test.m', public.create_venue('Hotel M')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.l')::uuid, '00000000-0000-0000-0000-0000000000e2', 'front_desk');
insert into public.rooms (venue_id, number) values
  (current_setting('test.l')::uuid, '301'), (current_setting('test.m')::uuid, '301');
-- A TV paired to hotel L's room 301, one paired to hotel M's, one waiting.
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
select repeat('a', 64), venue_id, id, now() from public.rooms
where venue_id = current_setting('test.l')::uuid;
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
select repeat('b', 64), venue_id, id, now() from public.rooms
where venue_id = current_setting('test.m')::uuid;
insert into private.tv_devices (token_hash, pair_code, code_expires_at)
values (repeat('c', 64), 'ABCDEF', now() + interval '15 minutes');
insert into public.venue_hook_keys (venue_id, key_hash, key_hint) values
  (current_setting('test.l')::uuid, repeat('1', 64), '1111');
insert into public.venue_hook_keys (venue_id, key_hash, key_hint, stopped_at) values
  (current_setting('test.m')::uuid, repeat('2', 64), '2222', now());

-- ===== 1. Only the Worker asks ================================================
do $$
declare f text;
begin
  foreach f in array array['public.tv_live_venue(text)', 'private.tv_live_venue(text)',
    'public.tv_nudge_venue(uuid,uuid)', 'private.tv_nudge_venue(uuid,uuid)',
    'public.hook_live_venue(text)', 'private.hook_live_venue(text)'] loop
    if has_function_privilege('authenticated', f, 'execute')
       or has_function_privilege('anon', f, 'execute') then
      raise exception 'FAIL 1: staff or the public can run %', f;
    end if;
    if not has_function_privilege('service_role', f, 'execute') then
      raise exception 'FAIL 1: the Worker cannot run %', f;
    end if;
  end loop;
end $$;
\echo 'PASS 1: only the Worker asks which venue a line belongs to'

-- ===== 2. A TV's line joins its own venue only ================================
set local role service_role;
do $$
begin
  if public.tv_live_venue(repeat('a', 64)) is distinct from current_setting('test.l')::uuid then
    raise exception 'FAIL 2: hotel L''s TV is not on hotel L''s line';
  end if;
  if public.tv_live_venue(repeat('b', 64)) is distinct from current_setting('test.m')::uuid then
    raise exception 'FAIL 2: hotel M''s TV is not on hotel M''s line';
  end if;
  if public.tv_live_venue(repeat('c', 64)) is not null then
    raise exception 'FAIL 2: a TV still waiting for its code got a line';
  end if;
  if public.tv_live_venue(repeat('9', 64)) is not null then
    raise exception 'FAIL 2: an unknown TV got a line';
  end if;
end $$;
reset role;
\echo 'PASS 2: a TV joins its own venue''s line, an unpaired or unknown one nothing'

-- ===== 3. Only someone who works there may nudge ==============================
update public.venue_members set removed_at = now()
where user_id = '00000000-0000-0000-0000-0000000000e2';
set local role service_role;
do $$
declare l uuid := current_setting('test.l')::uuid;
begin
  if not public.tv_nudge_venue('00000000-0000-0000-0000-0000000000e1', l) then
    raise exception 'FAIL 3: hotel L''s owner cannot nudge hotel L';
  end if;
  if public.tv_nudge_venue('00000000-0000-0000-0000-0000000000e3', l) then
    raise exception 'FAIL 3: hotel M''s owner can nudge hotel L';
  end if;
  if public.tv_nudge_venue('00000000-0000-0000-0000-0000000000e2', l) then
    raise exception 'FAIL 3: someone taken off can still nudge';
  end if;
  if public.tv_nudge_venue('00000000-0000-0000-0000-0000000000e1', current_setting('test.m')::uuid) then
    raise exception 'FAIL 3: hotel L''s owner can nudge hotel M';
  end if;
end $$;
reset role;
\echo 'PASS 3: only someone working at the venue, not taken off, may nudge it'

-- ===== 4. Only a working booking key names its venue ==========================
set local role service_role;
do $$
begin
  if public.hook_live_venue(repeat('1', 64)) is distinct from current_setting('test.l')::uuid then
    raise exception 'FAIL 4: a working key does not name its venue';
  end if;
  if public.hook_live_venue(repeat('2', 64)) is not null then
    raise exception 'FAIL 4: a stopped key still names its venue';
  end if;
  if public.hook_live_venue(repeat('3', 64)) is not null then
    raise exception 'FAIL 4: an unknown key names a venue';
  end if;
end $$;
reset role;
\echo 'PASS 4: only a working booking key names its venue'

rollback;
