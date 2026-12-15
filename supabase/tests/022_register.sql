-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 022_register.sql: who registers, and where the venue is
-- (20261215110000_register). The person who sets a venue up says whether
-- they are the owner, a manager or the admin, and has everything either way;
-- an admin is a job with everything; the person who set the venue up deals
-- with managers and admins; nobody else does, except an owner; the venue
-- keeps its country, city and address; one venue never reaches another.
-- Made up venues only; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin-f@test.amara'),
  ('00000000-0000-0000-0000-0000000000f2', 'second-admin-f@test.amara'),
  ('00000000-0000-0000-0000-0000000000f3', 'manager-f@test.amara'),
  ('00000000-0000-0000-0000-0000000000f4', 'kitchen-f@test.amara'),
  ('00000000-0000-0000-0000-0000000000a9', 'manager-g@test.amara');

-- ===== 1. Bad answers are refused =============================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
do $$
begin
  begin perform public.register_venue('Hotel F', 'hotel', 'Africa/Lagos', 'supervisor',
                                      'Nigeria', 'Lagos', null);
    raise exception 'FAIL 1: somebody registered as a supervisor';
  exception when check_violation then null; end;
  begin perform public.register_venue('Hotel F', 'hotel', 'Africa/Lagos', 'admin',
                                      ' ', 'Lagos', null);
    raise exception 'FAIL 1: a venue was set up with no country';
  exception when check_violation then null; end;
  begin perform public.register_venue('Hotel F', 'hotel', 'Africa/Lagos', 'admin',
                                      'Nigeria', '', null);
    raise exception 'FAIL 1: a venue was set up with no city';
  exception when check_violation then null; end;
  begin perform public.register_venue('Hotel F', 'hotel', 'Africa/Lagos', 'admin',
                                      'Nigeria', 'Lagos', repeat('a', 161));
    raise exception 'FAIL 1: an address of 161 letters was taken';
  exception when check_violation then null; end;
  if exists (select 1 from public.venues where name = 'Hotel F') then
    raise exception 'FAIL 1: a refused answer still left a venue behind';
  end if;
end $$;
\echo 'PASS 1: a job other than owner, manager or admin, or no country or city, is refused'

-- ===== 2. Registered as the admin: everything, and where the venue is ==========
select set_config('test.f', public.register_venue(' Hotel F ', 'hotel', 'Africa/Lagos', 'admin',
  ' Nigeria ', ' Lagos ', ' 12 Marina Road, Lagos Island ')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9"}';
select set_config('test.g', public.register_venue('Restaurant G', 'restaurant', 'Africa/Accra',
  'manager', 'Ghana', 'Accra', null)::text, true);
reset role;
do $$
declare f uuid := current_setting('test.f')::uuid;
        g uuid := current_setting('test.g')::uuid;
begin
  if not exists (select 1 from public.venues where id = f and name = 'Hotel F'
      and country = 'Nigeria' and city = 'Lagos'
      and address = '12 Marina Road, Lagos Island') then
    raise exception 'FAIL 2: the venue did not keep where it is';
  end if;
  if not exists (select 1 from public.venue_members where venue_id = f
      and user_id = '00000000-0000-0000-0000-0000000000f1' and role = 'admin'
      and can_desk and can_guests and can_all and admin_access) then
    raise exception 'FAIL 2: the admin who registered was not an admin with everything';
  end if;
  if not exists (select 1 from public.venue_members where venue_id = g
      and user_id = '00000000-0000-0000-0000-0000000000a9' and role = 'manager'
      and can_desk and can_guests and can_all and admin_access) then
    raise exception 'FAIL 2: the manager who registered was not a manager with everything';
  end if;
  if exists (select 1 from public.venue_members where venue_id in (f, g) and role = 'owner') then
    raise exception 'FAIL 2: an owner appeared that nobody said they were';
  end if;
  if not exists (select 1 from public.activity_log where venue_id = f
      and action = 'venue_created') then
    raise exception 'FAIL 2: setting the venue up was not written in the activity log';
  end if;
end $$;
\echo 'PASS 2: the person who registers gets their job, everything, and the venue keeps where it is'

-- ===== 3. Whoever set it up invites managers and admins ========================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select public.team_invite_person(current_setting('test.f')::uuid, 'second-admin-f@test.amara',
  'Bola Ade', 'admin', false, false, false, false);
select public.team_invite_person(current_setting('test.f')::uuid, 'manager-f@test.amara',
  'Musa Bello', 'manager', false, false, false, false);
select public.team_invite_person(current_setting('test.f')::uuid, 'kitchen-f@test.amara',
  'Efe Okon', 'kitchen', false, false, false, false);
do $$
begin
  begin perform public.team_invite_person(current_setting('test.f')::uuid, 'someone@test.amara',
                                          'Some One', 'owner', true, true, true, true);
    raise exception 'FAIL 3: somebody was invited as owner';
  exception when insufficient_privilege or check_violation then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select public.team_accept();
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select public.team_accept();
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f4"}';
select public.team_accept();
reset role;
do $$
declare f uuid := current_setting('test.f')::uuid;
begin
  if not exists (select 1 from public.venue_members where venue_id = f
      and user_id = '00000000-0000-0000-0000-0000000000f2' and role = 'admin'
      and can_desk and can_guests and can_all and admin_access) then
    raise exception 'FAIL 3: an invited admin, every tick off, did not get everything';
  end if;
end $$;
\echo 'PASS 3: whoever set the venue up invites a manager and an admin; nobody is invited as owner'

-- ===== 4. An admin who did not set it up deals with the rest only =============
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
do $$
declare f uuid := current_setting('test.f')::uuid;
begin
  if not private.is_admin(f) or not private.works_desk(f) or not private.sees_all(f) then
    raise exception 'FAIL 4: an admin was not let in';
  end if;
  if private.is_top(f) then
    raise exception 'FAIL 4: an invited admin counted as the one who set it up';
  end if;
  -- The rest of the team, yes.
  perform public.team_update(f, '00000000-0000-0000-0000-0000000000f4', null, 'kitchen',
                             true, false, false, false);
  begin perform public.team_update(f, '00000000-0000-0000-0000-0000000000f1', null,
                                   'front_desk', false, false, false, false);
    raise exception 'FAIL 4: an invited admin changed the person who set the venue up';
  exception when insufficient_privilege then null; end;
  begin perform public.team_remove(f, '00000000-0000-0000-0000-0000000000f3');
    raise exception 'FAIL 4: an invited admin took a manager off';
  exception when insufficient_privilege then null; end;
  begin perform public.team_update(f, '00000000-0000-0000-0000-0000000000f4', null, 'admin',
                                   true, true, true, true);
    raise exception 'FAIL 4: an invited admin made someone an admin';
  exception when insufficient_privilege then null; end;
  begin perform public.team_invite_person(f, 'another@test.amara', 'An Other', 'manager',
                                          true, true, true, true);
    raise exception 'FAIL 4: an invited admin invited a manager';
  exception when insufficient_privilege then null; end;
end $$;
\echo 'PASS 4: an invited admin changes the team, but not managers, admins or the one who set it up'

-- ===== 5. Made admin: everything, whatever the ticks say; and taken off ========
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select public.team_update(current_setting('test.f')::uuid, '00000000-0000-0000-0000-0000000000f4',
                          null, 'admin', false, false, false, false);
select public.team_remove(current_setting('test.f')::uuid, '00000000-0000-0000-0000-0000000000f2');
reset role;
do $$
begin
  if not exists (select 1 from public.venue_members
      where user_id = '00000000-0000-0000-0000-0000000000f4' and role = 'admin'
      and can_desk and can_guests and can_all and admin_access) then
    raise exception 'FAIL 5: someone made admin was given less than everything';
  end if;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
do $$
declare f uuid := current_setting('test.f')::uuid;
begin
  if private.is_admin(f) or private.sees_guests(f) or private.works_desk(f) then
    raise exception 'FAIL 5: an admin taken off kept access';
  end if;
end $$;
\echo 'PASS 5: made admin, given everything; taken off, given nothing'

-- ===== 6. One venue never reaches another =====================================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9"}';
do $$
declare f uuid := current_setting('test.f')::uuid;
begin
  if private.is_top(f) or private.is_admin(f) then
    raise exception 'FAIL 6: another venue''s manager counted here';
  end if;
  begin perform public.team_invite_person(f, 'x@test.amara', 'X Person', 'kitchen',
                                          false, false, false, false);
    raise exception 'FAIL 6: another venue''s manager invited here';
  exception when insufficient_privilege then null; end;
  update public.venues set city = 'Abuja' where id = f;
  if exists (select 1 from public.venues where id = f and city = 'Abuja') then
    raise exception 'FAIL 6: another venue''s manager moved this venue';
  end if;
end $$;
reset role;
set local role anon;
do $$
begin
  perform public.register_venue('Hotel Z', 'hotel', 'Africa/Lagos', 'owner', 'Nigeria', 'Lagos', null);
  raise exception 'FAIL 6: somebody not signed in set up a venue';
exception when insufficient_privilege then null;
end $$;
reset role;
\echo 'PASS 6: one venue never reaches another, and nobody signed out registers'

rollback;
