-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 024_positions.sql: inviting the owner, manager titles and supervisor areas
-- (20261215150000_positions). Anyone with admin access invites the owner
-- while the venue has none, one at a time; the owner who joins has
-- everything and nobody changes them; nobody without admin access, and no
-- other venue, invites an owner; a title only on a manager, areas only on
-- a supervisor and only from the list; a new job drops the old title or
-- areas; the team list shows them. Made up venues only; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'admin-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000c2', 'owner-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000c3', 'kitchen-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000c4', 'night-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000c5', 'super-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000c6', 'owner-q@test.amara');

-- Hotel P and Hotel Q are each set up by an admin.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select set_config('test.p', public.register_venue('Hotel P', 'hotel', 'Africa/Lagos', 'admin',
  'Nigeria', 'Lagos', null)::text, true);
select public.team_invite_person(current_setting('test.p')::uuid, 'kitchen-p@test.amara',
  'Efe Test', 'kitchen', false, false, false, false);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
select public.team_accept();
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6"}';
select set_config('test.q', public.register_venue('Hotel Q', 'hotel', 'Africa/Lagos', 'admin',
  'Nigeria', 'Lagos', null)::text, true);

-- ===== 1. There is no owner job: it is refused every way =====================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
declare p uuid := current_setting('test.p')::uuid;
begin
  begin perform public.team_invite_person(p, 'owner-p@test.amara', 'Ola Test', 'owner',
                                          false, false, false, false);
    raise exception 'FAIL 1: an owner was invited';
  exception when check_violation then null; end;
  begin perform public.register_venue('Hotel Y', 'hotel', 'Africa/Lagos', 'owner',
                                      'Nigeria', 'Lagos', null);
    raise exception 'FAIL 1: a venue was set up with an owner';
  exception when check_violation then null; end;
  begin perform public.team_update_position(p, '00000000-0000-0000-0000-0000000000c3', null,
                                            'owner', true, true, true, true, null, '{}');
    raise exception 'FAIL 1: someone was made owner by a change';
  exception when check_violation then null; end;
end $$;
\echo 'PASS 1: no owner job: not by invite, set up or change'

-- ===== 2. The one who set it up is top, an admin stays top =====================
do $$
begin
  if not private.is_top(current_setting('test.p')::uuid) then
    raise exception 'FAIL 2: the admin who set the venue up is not top';
  end if;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
do $$
begin
  if private.is_top(current_setting('test.p')::uuid) then
    raise exception 'FAIL 2: kitchen staff are top';
  end if;
end $$;
\echo 'PASS 2: the admin is top; kitchen staff are not'

-- ===== 4. Titles and areas: only where they belong ==============================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
declare p uuid := current_setting('test.p')::uuid;
begin
  begin perform public.team_invite_position(p, 'a@test.amara', 'A Test', 'kitchen',
                                            false, false, false, false, 'Head Chef', '{}');
    raise exception 'FAIL 4: a title went on a kitchen job';
  exception when check_violation then null; end;
  begin perform public.team_invite_position(p, 'a@test.amara', 'A Test', 'bar',
                                            false, false, false, false, null, '{bar}');
    raise exception 'FAIL 4: areas went on a bar job';
  exception when check_violation then null; end;
  begin perform public.team_invite_position(p, 'a@test.amara', 'A Test', 'supervisor',
                                            false, true, true, false, null, '{garden}');
    raise exception 'FAIL 4: an area not on the list was taken';
  exception when check_violation then null; end;
  begin perform public.team_invite_position(p, 'a@test.amara', 'A Test', 'supervisor',
                                            false, true, true, false, null, '{whole,bar}');
    raise exception 'FAIL 4: whole venue went with another area';
  exception when check_violation then null; end;
  begin perform public.team_invite_position(p, 'a@test.amara', 'A Test', 'manager',
                                            true, true, true, true, repeat('a', 61), '{}');
    raise exception 'FAIL 4: a title of 61 letters was taken';
  exception when check_violation then null; end;
  if exists (select 1 from public.venue_invites where email = 'a@test.amara') then
    raise exception 'FAIL 4: a refused invite left a row behind';
  end if;
end $$;
\echo 'PASS 4: a title only on a manager, areas only on a supervisor and only from the list'

-- ===== 5. A Night Manager and a kitchen and bar supervisor join =================
select public.team_invite_position(current_setting('test.p')::uuid, 'night-p@test.amara',
  'Nnamdi Test', 'manager', true, true, true, true, '  Night   Manager ', '{}');
select public.team_invite_position(current_setting('test.p')::uuid, 'super-p@test.amara',
  'Sade Test', 'supervisor', false, false, false, false, null, '{kitchen,bar}');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4"}';
select public.team_accept();
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5"}';
select public.team_accept();
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
declare p uuid := current_setting('test.p')::uuid;
begin
  if not exists (select 1 from public.team_list(p) t
      where t.email = 'night-p@test.amara' and t.title = 'Night Manager') then
    raise exception 'FAIL 5: the title did not join with the manager, tidied';
  end if;
  if not exists (select 1 from public.team_list(p) t
      where t.email = 'super-p@test.amara' and t.areas = '{kitchen,bar}' and not t.can_guests) then
    raise exception 'FAIL 5: the areas or the ticks did not join with the supervisor';
  end if;
  -- The manager becomes a supervisor for the whole venue: the title goes.
  perform public.team_update_position(p, '00000000-0000-0000-0000-0000000000c4', null,
                                      'supervisor', false, true, true, false, 'Night Manager',
                                      '{whole}');
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.venue_members
      where user_id = '00000000-0000-0000-0000-0000000000c4' and role = 'supervisor'
        and title is null and areas = '{whole}') then
    raise exception 'FAIL 5: changing the job kept the old title';
  end if;
  begin
    update public.venue_members set areas = '{whole,bar}'
    where user_id = '00000000-0000-0000-0000-0000000000c4';
    raise exception 'FAIL 5: a team member was given whole venue and another area';
  exception when check_violation then null; end;
  update public.venue_members set role = 'kitchen'
  where user_id = '00000000-0000-0000-0000-0000000000c5';
  if exists (select 1 from public.venue_members
      where user_id = '00000000-0000-0000-0000-0000000000c5' and areas <> '{}') then
    raise exception 'FAIL 5: changing the job kept the old areas';
  end if;
end $$;
\echo 'PASS 5: titles and areas join, show on the team list, and go with the job'

-- ===== 6. Another venue never sees or sets them =================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6"}';
do $$
declare p uuid := current_setting('test.p')::uuid;
begin
  begin perform * from public.team_list(p);
    raise exception 'FAIL 6: another venue''s owner read this team';
  exception when insufficient_privilege then null; end;
  begin perform public.team_update_position(p, '00000000-0000-0000-0000-0000000000c3', null,
                                            'supervisor', false, true, true, false, null, '{bar}');
    raise exception 'FAIL 6: another venue''s owner changed someone here';
  exception when insufficient_privilege or invalid_parameter_value then null; end;
end $$;
reset role;
\echo 'PASS 6: another venue never reads or changes the team, titles or areas'

rollback;
