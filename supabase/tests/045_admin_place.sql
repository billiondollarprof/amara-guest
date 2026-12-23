-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 045_admin_place.sql: Admin (20261223140000_admin_place). Nobody takes off
-- their own admin access; another admin does, and the log says who. An admin
-- and a manager switch to another job and back; meanwhile only an admin may
-- change them. Admin access alone never makes a manager or an admin. The log
-- is read by those who see everything, for their own venue, and never shows a
-- guest's name. Made up people only; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'maker-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000e2', 'admin2-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000e3', 'manager-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000e4', 'desk-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000e5', 'sup-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000e6', 'm2-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000e7', 'm3-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000e9', 'other-p@test.amara');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select set_config('test.p', public.register_venue('Hotel P', 'hotel', 'Africa/Lagos', 'admin',
  'Nigeria', 'Lagos', null)::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e9"}';
select set_config('test.q', public.register_venue('Hotel Q', 'hotel', 'Africa/Lagos', 'admin',
  'Nigeria', 'Lagos', null)::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role, full_name, admin_access) values
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000000e2', 'admin', 'Second Admin', true),
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000000e3', 'manager', 'Mary Manager', true),
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000000e4', 'front_desk', 'Dayo Desk', true),
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000000e5', 'supervisor', 'Sola Sup', false);

-- Who is acting, and one change, in a line each.
create function pg_temp.am(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-0000000000' || n || '"}', true) $$;
create function pg_temp.put(who text, job text, adm boolean) returns void language sql as $$
  select public.team_update_position(current_setting('test.p')::uuid,
    ('00000000-0000-0000-0000-0000000000' || who)::uuid, null, job,
    true, true, false, adm, null, '{}') $$;
-- What a change answers: ok, or the reason it was refused.
create function pg_temp.answer(who text, job text, adm boolean) returns text
language plpgsql as $$
begin
  perform pg_temp.put(who, job, adm);
  return 'ok';
exception when others then return sqlerrm;
end $$;
create function pg_temp.row_of(who text) returns text language sql security definer as $$
  select role || ',' || admin_access || ',' || coalesce(home_role, '-') from public.venue_members
  where venue_id = current_setting('test.p')::uuid
    and user_id = ('00000000-0000-0000-0000-0000000000' || who)::uuid $$;

-- ===== 1. Nobody takes off their own admin access ==============================
set local role authenticated;
do $$
begin
  perform pg_temp.am('e4');
  if pg_temp.answer('e4', 'front_desk', false) <> 'own_admin' then
    raise exception 'FAIL 1: front desk took off their own admin access'; end if;
  perform pg_temp.am('e2');
  if pg_temp.answer('e2', 'front_desk', false) <> 'own_admin' then
    raise exception 'FAIL 1: an admin took off their own admin access'; end if;
  begin perform public.team_change(current_setting('test.p')::uuid,
    '00000000-0000-0000-0000-0000000000e2', 'bar');
    raise exception 'FAIL 1: the older door took it off';
  exception when insufficient_privilege then null; end;
end $$;
\echo 'PASS 1: your own admin access stays'

-- ===== 2. An admin switches job and comes back =================================
do $$
begin
  perform pg_temp.am('e2');
  if pg_temp.answer('e2', 'front_desk', true) <> 'ok'
     or pg_temp.row_of('e2') <> 'front_desk,true,admin' then
    raise exception 'FAIL 2: the switch to front desk (%)', pg_temp.row_of('e2'); end if;
  -- A second switch still remembers.
  perform pg_temp.put('e2', 'kitchen', true);
  if pg_temp.row_of('e2') <> 'kitchen,true,admin' then
    raise exception 'FAIL 2: a second switch forgot'; end if;
  -- Still an admin: they deal with a manager.
  if pg_temp.answer('e3', 'manager', true) <> 'ok' then
    raise exception 'FAIL 2: an admin working in the kitchen lost their say'; end if;
  -- A manager and a front desk with admin access may not touch them.
  perform pg_temp.am('e3');
  if pg_temp.answer('e2', 'kitchen', false) = 'ok' then
    raise exception 'FAIL 2: a manager took an admin''s access off'; end if;
  perform pg_temp.am('e4');
  if pg_temp.answer('e2', 'kitchen', false) = 'ok' then
    raise exception 'FAIL 2: front desk took an admin''s access off'; end if;
  begin perform private.team_remove(current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000000e2');
    raise exception 'FAIL 2: front desk took an admin off the team';
  exception when insufficient_privilege then null; end;
  perform pg_temp.am('e2');
  if pg_temp.answer('e2', 'admin', true) <> 'ok' or pg_temp.row_of('e2') <> 'admin,true,-' then
    raise exception 'FAIL 2: could not switch back (%)', pg_temp.row_of('e2'); end if;
end $$;
\echo 'PASS 2: an admin switches job, stays an admin, and switches back'

-- ===== 3. A manager too, and keeps their place among the 3 ======================
do $$
declare p uuid := current_setting('test.p')::uuid;
begin
  perform pg_temp.am('e3');
  if pg_temp.answer('e3', 'admin', true) = 'ok' then
    raise exception 'FAIL 3: a manager made themselves admin'; end if;
  perform pg_temp.put('e3', 'bar', true);
  if pg_temp.row_of('e3') <> 'bar,true,manager' then raise exception 'FAIL 3: the switch'; end if;
  if pg_temp.answer('e3', 'admin', true) = 'ok' then
    raise exception 'FAIL 3: a manager at the bar made themselves admin'; end if;
  perform pg_temp.am('e1');
  perform public.team_invite(p, 'm2-p@test.amara', 'manager');
  perform public.team_invite(p, 'm3-p@test.amara', 'manager');
  begin perform public.team_invite(p, 'm4-p@test.amara', 'manager');
    raise exception 'FAIL 3: the place of a manager working the bar was given away';
  exception when check_violation then null; end;
  perform pg_temp.am('e3');
  if pg_temp.answer('e3', 'manager', true) <> 'ok' or pg_temp.row_of('e3') <> 'manager,true,-' then
    raise exception 'FAIL 3: a manager could not switch back'; end if;
end $$;
\echo 'PASS 3: a manager switches and comes back; their place is kept'

-- ===== 4. Admin access alone never makes a manager or an admin ==================
do $$
begin
  perform pg_temp.am('e4');
  if pg_temp.answer('e4', 'admin', true) = 'ok' or pg_temp.answer('e4', 'manager', true) = 'ok' then
    raise exception 'FAIL 4: front desk with admin access made themselves more'; end if;
  if pg_temp.answer('e4', 'bar', true) <> 'ok' or pg_temp.row_of('e4') <> 'bar,true,-' then
    raise exception 'FAIL 4: their own ordinary switch'; end if;
  perform pg_temp.put('e4', 'front_desk', true);
  -- No admin access: not even their own job.
  perform pg_temp.am('e5');
  if pg_temp.answer('e5', 'front_desk', true) = 'ok' then
    raise exception 'FAIL 4: a plain supervisor changed their own job'; end if;
end $$;
\echo 'PASS 4: nobody makes themselves more than they are'

-- ===== 5. Another admin takes it off, for good, and the log says who ============
do $$
declare p uuid := current_setting('test.p')::uuid; n int;
begin
  perform pg_temp.am('e2');
  perform pg_temp.put('e2', 'front_desk', true);
  perform pg_temp.am('e1');
  perform pg_temp.put('e2', 'front_desk', false);
  if pg_temp.row_of('e2') <> 'front_desk,false,-' then
    raise exception 'FAIL 5: another admin could not take it off (%)', pg_temp.row_of('e2'); end if;
  perform pg_temp.am('e2');
  if pg_temp.answer('e2', 'admin', true) = 'ok' then
    raise exception 'FAIL 5: they gave it back to themselves'; end if;
  perform pg_temp.am('e1');
  if not exists (select 1 from public.activity_list(p) where action = 'admin_taken'
      and actor_id = '00000000-0000-0000-0000-0000000000e1' and about = 'Second Admin') then
    raise exception 'FAIL 5: the log does not say who took it off'; end if;
  if not exists (select 1 from public.activity_list(p) where action = 'job_changed'
      and detail = 'kitchen' and actor = 'Second Admin' and about = 'Second Admin' and own)
     or exists (select 1 from public.activity_list(p) where action = 'admin_taken' and own) then
    raise exception 'FAIL 5: a job switch is not in the log'; end if;
  -- Given a new job by another admin: where they came from is over.
  perform pg_temp.put('e2', 'admin', true);
  if not exists (select 1 from public.activity_list(p) where action = 'admin_given') then
    raise exception 'FAIL 5: admin access given is not in the log'; end if;
  perform pg_temp.put('e2', 'front_desk', true);
  if pg_temp.row_of('e2') <> 'front_desk,true,-' then
    raise exception 'FAIL 5: a demoted admin kept a way back'; end if;
  -- Taken off the team, then put back: the way back is gone too.
  perform pg_temp.am('e3');
  perform pg_temp.put('e3', 'bar', true);
  perform pg_temp.am('e1');
  perform private.team_remove(p, '00000000-0000-0000-0000-0000000000e3');
  perform public.team_restore(p, '00000000-0000-0000-0000-0000000000e3');
  if pg_temp.row_of('e3') <> 'bar,true,-' then
    raise exception 'FAIL 5: put back with a way back to manager'; end if;
end $$;
\echo 'PASS 5: another admin takes it off for good, and the log names both'

-- ===== 5b. The only admin switches too, and comes back ==========================
do $$
declare q uuid := current_setting('test.q')::uuid; me uuid := '00000000-0000-0000-0000-0000000000e9';
begin
  perform pg_temp.am('e9');
  perform public.team_update_position(q, me, null, 'front_desk', true, true, false, true, null, '{}');
  perform public.team_update_position(q, me, null, 'admin', true, true, true, true, null, '{}');
  if (select role from public.venue_members where venue_id = q and user_id = me) <> 'admin' then
    raise exception 'FAIL 5b: the only admin could not switch and come back'; end if;
end $$;
\echo 'PASS 5b: the only admin switches job and comes back'

-- ===== 6. The log: rooms, never guests; pages; one person =======================
reset role;
select pg_temp.am('e1');
insert into public.rooms (venue_id, number) values (current_setting('test.p')::uuid, '707');
set local role authenticated;
do $$
declare p uuid := current_setting('test.p')::uuid; r uuid; s uuid; last bigint; n int; text_all text;
begin
  perform pg_temp.am('e1');
  select id into r from public.rooms where venue_id = p and number = '707';
  select stay_id into s from public.check_in(p, r, 'Zebulon Guestname', '+2348000000771');
  perform public.record_payment(s, 500000, 'cash', 'room');
  if (select count(*) from public.activity_list(p) where room = '707'
      and action in ('checked_in', 'payment_recorded')) <> 2 then
    raise exception 'FAIL 6: a check in and a payment do not name the room'; end if;
  if (select amount_minor from public.activity_list(p) where action = 'payment_recorded')
     is distinct from 500000 then
    raise exception 'FAIL 6: a payment does not say how much'; end if;
  select string_agg(l::text, ' ') into text_all from public.activity_list(p) l;
  if text_all ilike '%zebulon%' or text_all like '%771%' then
    raise exception 'FAIL 6: a guest reached the log'; end if;
  -- Hotel Q's admin has just switched job there (5b): not in this hotel's log.
  if exists (select 1 from public.activity_list(p)
             where actor_id = '00000000-0000-0000-0000-0000000000e9') then
    raise exception 'FAIL 6: another hotel''s lines are in the log'; end if;
  if exists (select 1 from public.activity_list(p, '00000000-0000-0000-0000-0000000000e3')
             where actor_id <> '00000000-0000-0000-0000-0000000000e3')
     or not exists (select 1 from public.activity_list(p, '00000000-0000-0000-0000-0000000000e3')) then
    raise exception 'FAIL 6: one person''s log'; end if;
end $$;
reset role;
-- 60 more lines, one of them pointing at nothing that makes sense.
insert into public.activity_log (venue_id, action, record_table, record_id)
select current_setting('test.p')::uuid, 'room_viewed', 'rooms', 'not a record'
from generate_series(1, 60);
set local role authenticated;
do $$
declare p uuid := current_setting('test.p')::uuid; last bigint;
begin
  perform pg_temp.am('e1');
  if (select count(*) from public.activity_list(p)) <> 50 then
    raise exception 'FAIL 6: a page is not 50 lines'; end if;
  select min(id) into last from public.activity_list(p);
  if exists (select 1 from public.activity_list(p, null, last) where id >= last)
     or not exists (select 1 from public.activity_list(p, null, last) where action = 'checked_in') then
    raise exception 'FAIL 6: Show earlier does not carry on'; end if;
end $$;
\echo 'PASS 6: the log names rooms, never guests, a page at a time'

-- ===== 7. Who reads it =========================================================
do $$
declare p uuid := current_setting('test.p')::uuid;
begin
  perform pg_temp.am('e5');
  perform public.activity_list(p);
  perform pg_temp.am('e9');
  begin perform public.activity_list(p);
    raise exception 'FAIL 7: another hotel read the log';
  exception when insufficient_privilege then null; end;
  perform pg_temp.am('e1');
  perform pg_temp.put('e4', 'front_desk', false);
  perform pg_temp.am('e4');
  begin perform public.activity_list(p);
    raise exception 'FAIL 7: front desk read the log';
  exception when insufficient_privilege then null; end;
end $$;
\echo 'PASS 7: only those who see everything, and only their own venue'

rollback;
