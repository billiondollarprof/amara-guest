-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 040_no_owner.sql: a hotel has no owner job, only admin
-- (20261221100000_no_owner). The job is refused on the table itself; the last
-- person with admin access cannot lose it (demoted, taken off, or by
-- themselves); a person with admin access may change their own job; nobody
-- removes themselves; at most 3 managers, invites that are still open
-- counted; a manager cannot make a manager or an admin; one venue never
-- reaches another. Made up venues only; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'admin-n@test.amara'),
  ('00000000-0000-0000-0000-0000000000d2', 'admin2-n@test.amara'),
  ('00000000-0000-0000-0000-0000000000d3', 'm1-n@test.amara'),
  ('00000000-0000-0000-0000-0000000000d4', 'm2-n@test.amara'),
  ('00000000-0000-0000-0000-0000000000d5', 'm3-n@test.amara'),
  ('00000000-0000-0000-0000-0000000000d6', 'm4-n@test.amara'),
  ('00000000-0000-0000-0000-0000000000d7', 'desk-n@test.amara'),
  ('00000000-0000-0000-0000-0000000000d8', 'other-n@test.amara');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select set_config('test.n', public.register_venue('Hotel N', 'hotel', 'Africa/Lagos', 'admin',
  'Nigeria', 'Lagos', null)::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d8"}';
select set_config('test.o', public.register_venue('Hotel O', 'hotel', 'Africa/Lagos', 'admin',
  'Nigeria', 'Lagos', null)::text, true);

-- ===== 1. The table itself refuses owner ======================================
reset role;
do $$
begin
  begin update public.venue_members set role = 'owner'
    where venue_id = current_setting('test.n')::uuid;
    raise exception 'FAIL 1: a member was made owner';
  exception when check_violation then null; end;
  begin insert into public.venue_invites (venue_id, email, role)
    values (current_setting('test.n')::uuid, 'x@test.amara', 'owner');
    raise exception 'FAIL 1: an owner invite was stored';
  exception when check_violation then null; end;
end $$;
\echo 'PASS 1: owner is not a job, on members or invites'

-- ===== 2. Three managers, with titles; a fourth is refused =====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
do $$
declare n uuid := current_setting('test.n')::uuid;
begin
  perform public.team_invite_position(n, 'm1-n@test.amara', 'Manager One', 'manager',
    false, false, false, false, 'General Manager', '{}');
  perform public.team_invite_position(n, 'm2-n@test.amara', 'Manager Two', 'manager',
    false, false, false, false, 'Night Manager', '{}');
  perform public.team_invite_position(n, 'm3-n@test.amara', 'Manager Three', 'manager',
    false, false, false, false, null, '{}');
  begin perform public.team_invite_position(n, 'm4-n@test.amara', 'Manager Four', 'manager',
    false, false, false, false, null, '{}');
    raise exception 'FAIL 2: a fourth manager invite was taken';
  exception when check_violation then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
select public.team_accept();
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d4"}';
select public.team_accept();
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d5"}';
select public.team_accept();
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
do $$
declare n uuid := current_setting('test.n')::uuid;
begin
  -- Working managers count too.
  begin perform public.team_invite_position(n, 'm4-n@test.amara', 'Manager Four', 'manager',
    false, false, false, false, null, '{}');
    raise exception 'FAIL 2: a fourth manager was invited';
  exception when check_violation then null; end;
  -- Someone changed into a manager counts as well.
  perform public.team_invite_person(n, 'desk-n@test.amara', 'Desk Person', 'front_desk',
    false, false, false, false);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d7"}', true);
  perform public.team_accept();
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
  begin perform public.team_update_position(n, '00000000-0000-0000-0000-0000000000d7', null,
    'manager', true, true, true, true, 'Duty Manager', '{}');
    raise exception 'FAIL 2: someone was made the fourth manager';
  exception when check_violation then null; end;
  -- The title of a manager changes without needing room.
  perform public.team_update_position(n, '00000000-0000-0000-0000-0000000000d3', null,
    'manager', true, true, true, true, 'Managing Director', '{}');
  if (select title from public.venue_members
      where venue_id = n and user_id = '00000000-0000-0000-0000-0000000000d3') <> 'Managing Director' then
    raise exception 'FAIL 2: the manager title did not change';
  end if;
end $$;
\echo 'PASS 2: three managers with editable titles; a fourth is refused'

-- ===== 3. A manager cannot make a manager or an admin ===========================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
do $$
declare n uuid := current_setting('test.n')::uuid;
begin
  begin perform public.team_update_position(n, '00000000-0000-0000-0000-0000000000d7', null,
    'admin', true, true, true, true, null, '{}');
    raise exception 'FAIL 3: a manager made an admin';
  exception when insufficient_privilege then null; end;
  begin perform public.team_update_position(n, '00000000-0000-0000-0000-0000000000d1', null,
    'front_desk', true, false, false, false, null, '{}');
    raise exception 'FAIL 3: a manager changed an admin';
  exception when insufficient_privilege then null; end;
end $$;
\echo 'PASS 3: a manager deals with neither managers nor admins'

-- ===== 4. The last admin guard ==================================================
-- Managers have admin access too, so the guard is tested in a venue where the
-- admin is the only one: Hotel O.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d8"}';
do $$
declare o uuid := current_setting('test.o')::uuid;
begin
  begin perform public.team_update_position(o, '00000000-0000-0000-0000-0000000000d8', null,
    'front_desk', true, false, false, false, null, '{}');
    raise exception 'FAIL 4: the only admin made themselves front desk';
  exception when check_violation then null; end;
  begin perform private.team_remove(o, '00000000-0000-0000-0000-0000000000d8');
    raise exception 'FAIL 4: the only admin took themselves off';
  exception when insufficient_privilege then null; end;
  -- A second admin joins; now the first may step down, and the second may not
  -- then leave the venue with nobody.
  perform public.team_invite_person(o, 'admin2-n@test.amara', 'Second Admin', 'admin',
    false, false, false, false);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2"}', true);
  perform public.team_accept();
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d8"}', true);
  perform public.team_update_position(o, '00000000-0000-0000-0000-0000000000d8', null,
    'front_desk', true, false, false, false, null, '{}');
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2"}', true);
  begin perform public.team_update_position(o, '00000000-0000-0000-0000-0000000000d2', null,
    'front_desk', true, false, false, false, null, '{}');
    raise exception 'FAIL 4: the last admin was demoted';
  exception when check_violation then null; end;
  begin perform private.team_remove(o, '00000000-0000-0000-0000-0000000000d8');
  exception when others then raise exception 'FAIL 4: the admin could not take a front desk off: %', sqlerrm; end;
end $$;
-- Even straight on the table (as the database itself would), the guard holds.
reset role;
do $$
begin
  begin update public.venue_members set removed_at = now()
    where venue_id = current_setting('test.o')::uuid
      and user_id = '00000000-0000-0000-0000-0000000000d2';
    raise exception 'FAIL 4: the last admin was taken off directly';
  exception when check_violation then null; end;
end $$;
\echo 'PASS 4: the last admin cannot be demoted or taken off; others can step down'

-- ===== 5. One venue never reaches another =======================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d8"}';
do $$
declare n uuid := current_setting('test.n')::uuid;
begin
  begin perform public.team_update_position(n, '00000000-0000-0000-0000-0000000000d7', null,
    'bar', true, false, false, false, null, '{}');
    raise exception 'FAIL 5: another venue''s admin changed someone here';
  exception when insufficient_privilege or invalid_parameter_value then null; end;
end $$;
\echo 'PASS 5: another venue''s admin reaches nobody here'

rollback;
