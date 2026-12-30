-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 048_pair_tick.sql: who may pair a TV. Made up people and TVs only; rolled
-- back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000048' || n)::uuid, 'p' || n || '@test.amara'
from unnest(array['a1','a2','a3','a4','a5','b1']) n;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000048a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '101');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000048b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000048a2', 'front_desk'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000048a3', 'housekeeping');
create function pg_temp.pairs(who text) returns boolean language sql as $$
  select can_pair from public.venue_members
  where venue_id = current_setting('test.a')::uuid
    and user_id = ('00000000-0000-0000-0000-0000000048' || who)::uuid $$;
-- Asks may_pair as that person, about that venue.
create function pg_temp.may(who text, venue text) returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000048' || who)::text, true);
  return private.may_pair(current_setting('test.' || venue)::uuid);
end $$;

-- ===== 1. What each job starts with ==========================================
do $$
begin
  if not pg_temp.pairs('a1') or not pg_temp.pairs('a2') or pg_temp.pairs('a3') then
    raise exception 'FAIL 1: the jobs start with the wrong tick';
  end if;
  if not pg_temp.may('a1', 'a') or not pg_temp.may('a2', 'a') or pg_temp.may('a3', 'a') then
    raise exception 'FAIL 1: the wrong people may pair';
  end if;
  if pg_temp.may('a1', 'b') or pg_temp.may('a2', 'b') or pg_temp.may('b1', 'a') then
    raise exception 'FAIL 1: somebody may pair at another hotel';
  end if;
  if has_function_privilege('anon', 'private.may_pair(uuid)', 'execute') then
    raise exception 'FAIL 1: the public can ask';
  end if;
end $$;
\echo 'PASS 1: admin and front desk may pair, housekeeping may not, and only at their own hotel'

-- ===== 2. Admin gives it and takes it; an older page changes nothing =========
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000048a1"}';
create function pg_temp.change(who text, job text, pair boolean) returns void language sql as $$
  select public.team_update_position(current_setting('test.a')::uuid,
    ('00000000-0000-0000-0000-0000000048' || who)::uuid, null, job,
    false, false, false, false, null, '{}', pair) $$;
do $$
begin
  perform pg_temp.change('a3', 'housekeeping', true);
  if not pg_temp.pairs('a3') then raise exception 'FAIL 2: the tick was not given'; end if;
  -- No p_pair at all, as a page from before sends it.
  perform public.team_update_position(p_venue_id => current_setting('test.a')::uuid,
    p_user_id => '00000000-0000-0000-0000-0000000048a3', p_full_name => 'Ada Test',
    p_role => 'housekeeping', p_desk => false, p_guests => false, p_all => false,
    p_admin => false, p_title => null, p_areas => '{}');
  if not pg_temp.pairs('a3') then raise exception 'FAIL 2: an older page took the tick away'; end if;
  perform pg_temp.change('a2', 'front_desk', false);
  if pg_temp.pairs('a2') then raise exception 'FAIL 2: the tick was not taken'; end if;
  if (select count(*) from public.team_list(current_setting('test.a')::uuid) where can_pair) <> 2 then
    raise exception 'FAIL 2: the team list does not show the tick';
  end if;
end $$;
-- A new job starts with that job's answer, unless one is given with it.
do $$
begin
  perform pg_temp.change('a3', 'kitchen', null);
  if pg_temp.pairs('a3') then raise exception 'FAIL 2: the kitchen kept the old job''s tick'; end if;
  perform pg_temp.change('a3', 'front_desk', null);
  if not pg_temp.pairs('a3') then raise exception 'FAIL 2: a new front desk may not pair'; end if;
  perform pg_temp.change('a3', 'housekeeping', true);
  if not pg_temp.pairs('a3') then raise exception 'FAIL 2: a new job lost the tick given with it'; end if;
  perform pg_temp.change('a3', 'manager', false);
  if not pg_temp.pairs('a3') then raise exception 'FAIL 2: a manager may not pair'; end if;
  perform pg_temp.change('a3', 'housekeeping', false);
end $$;
reset role;
do $$
begin
  if pg_temp.may('a2', 'a') or pg_temp.may('a3', 'a') then
    raise exception 'FAIL 2: a tick taken off still pairs';
  end if;
end $$;
\echo 'PASS 2: admin gives and takes the tick; a new job starts with its own'

-- ===== 3. Nobody gives it to themselves ======================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000048a3"}';
do $$
begin
  begin
    perform pg_temp.change('a3', 'housekeeping', true);
    raise exception 'FAIL 3: housekeeping gave themselves the tick';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.venue_members set can_pair = true;
    if found then raise exception 'FAIL 3: the table took it'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;
\echo 'PASS 3: nobody gives it to themselves'

-- ===== 4. Invites carry it, and the job decides when they do not =============
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000048a1"}';
select public.team_invite_position(current_setting('test.a')::uuid, 'p' || n || '@test.amara',
  'Made Up', job, false, false, false, false, null, '{}', pair)
from (values ('a4', 'housekeeping', true), ('a5', 'front_desk', null)) v (n, job, pair);
reset role;
do $$
declare who text;
begin
  foreach who in array array['a4', 'a5'] loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', '00000000-0000-0000-0000-0000000048' || who)::text, true);
    perform public.team_accept();
  end loop;
  if not pg_temp.pairs('a4') or not pg_temp.pairs('a5') then
    raise exception 'FAIL 4: an invite lost its tick';
  end if;
end $$;
-- Off the team means no pairing; back on a new invite, that invite's tick.
update public.venue_members set removed_at = now()
where user_id in ('00000000-0000-0000-0000-0000000048a4', '00000000-0000-0000-0000-0000000048a5')
  and venue_id = current_setting('test.a')::uuid;
do $$
begin
  if pg_temp.may('a4', 'a') or pg_temp.may('a5', 'a') then
    raise exception 'FAIL 4: somebody taken off the team may still pair';
  end if;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000048a1"}';
select public.team_invite_position(current_setting('test.a')::uuid, 'p' || n || '@test.amara',
  'Made Up', 'kitchen', false, false, false, false, null, '{}', pair)
from (values ('a4', false), ('a5', true)) v (n, pair);
reset role;
do $$
declare who text;
begin
  foreach who in array array['a4', 'a5'] loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', '00000000-0000-0000-0000-0000000048' || who)::text, true);
    perform public.team_accept();
  end loop;
  if pg_temp.pairs('a4') or not pg_temp.pairs('a5') then
    raise exception 'FAIL 4: coming back did not take the new invite''s tick';
  end if;
end $$;
\echo 'PASS 4: invites carry the tick, and somebody taken off cannot pair'

rollback;
