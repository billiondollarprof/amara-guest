-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 021_invite_ticks.sql: the invite the Rhema way (20261215090000_invite_ticks).
-- A job sets the four ticks; an admin may change each; the database obeys
-- the ticks; a name comes with every new invite and stays on joining; the
-- owner and managers always have everything; nobody changes themselves;
-- one venue never reaches another's team. Made up venues only; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'owner-d@test.amara'),
  ('00000000-0000-0000-0000-0000000000d2', 'desk-d@test.amara'),
  ('00000000-0000-0000-0000-0000000000d3', 'super-d@test.amara'),
  ('00000000-0000-0000-0000-0000000000d4', 'manager-d@test.amara'),
  ('00000000-0000-0000-0000-0000000000d5', 'chioma@test.amara'),
  ('00000000-0000-0000-0000-0000000000e1', 'owner-e@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select set_config('test.d', public.create_venue('Hotel D')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select set_config('test.e', public.create_venue('Hotel E')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000000d2', 'front_desk'),
  (current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000000d3', 'supervisor');
-- A manager added with every tick off still gets everything.
insert into public.venue_members (venue_id, user_id, role, admin_access, can_desk, can_guests, can_all)
values (current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000000d4', 'manager',
        false, false, false, false);

-- ===== 1. A job sets the ticks =================================================
do $$
declare d uuid := current_setting('test.d')::uuid;
begin
  if not exists (select 1 from public.venue_members where venue_id = d
      and user_id = '00000000-0000-0000-0000-0000000000d2'
      and can_desk and can_guests and not can_all and not admin_access) then
    raise exception 'FAIL 1: front desk did not start with desk and guests only';
  end if;
  if not exists (select 1 from public.venue_members where venue_id = d
      and user_id = '00000000-0000-0000-0000-0000000000d3'
      and not can_desk and can_guests and can_all and not admin_access) then
    raise exception 'FAIL 1: a supervisor did not start seeing everything, changing nothing';
  end if;
  if not exists (select 1 from public.venue_members where venue_id = d
      and user_id = '00000000-0000-0000-0000-0000000000d4'
      and can_desk and can_guests and can_all and admin_access) then
    raise exception 'FAIL 1: a manager was given less than everything';
  end if;
  if not exists (select 1 from public.venue_members where venue_id = d
      and user_id = '00000000-0000-0000-0000-0000000000d1'
      and can_desk and can_guests and can_all and admin_access) then
    raise exception 'FAIL 1: the owner was given less than everything';
  end if;
end $$;
\echo 'PASS 1: each job starts with its own ticks; owner and manager have everything'

-- ===== 2. Invite with a name and ticks; joining keeps both =====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
do $$
declare d uuid := current_setting('test.d')::uuid;
begin
  begin perform public.team_invite_person(d, 'chioma@test.amara', ' ', 'kitchen',
                                          false, false, false, false);
    raise exception 'FAIL 2: an invite without a name was taken';
  exception when check_violation then null; end;
  begin perform public.team_invite_person(d, 'chioma@test.amara', 'C', 'kitchen',
                                          false, false, false, false);
    raise exception 'FAIL 2: a one letter name was taken';
  exception when check_violation then null; end;
  -- Kitchen, with the desk tick added by the admin.
  perform public.team_invite_person(d, 'Chioma@Test.Amara', ' Chioma Eze ', 'kitchen',
                                    true, false, false, false);
  if not exists (select 1 from public.venue_invites where venue_id = d
      and email = 'chioma@test.amara' and full_name = 'Chioma Eze'
      and can_desk and not can_guests and not can_all and not admin_access) then
    raise exception 'FAIL 2: the invite did not keep the name and the ticks';
  end if;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d5"}';
select public.team_accept();
do $$
declare d uuid := current_setting('test.d')::uuid;
begin
  if not private.works_desk(d) then
    raise exception 'FAIL 2: the desk tick did not let them work the desk';
  end if;
  if private.sees_guests(d) or private.sees_all(d) or private.is_admin(d) then
    raise exception 'FAIL 2: they were given more than their ticks';
  end if;
end $$;
reset role;
do $$
begin
  if (select full_name from public.venue_members
      where user_id = '00000000-0000-0000-0000-0000000000d5') <> 'Chioma Eze' then
    raise exception 'FAIL 2: the name did not come with them';
  end if;
end $$;
\echo 'PASS 2: an invite needs a name, and joining keeps the name and the ticks'

-- ===== 3. An admin changes the ticks; the database obeys them ==================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
-- Front desk loses the desk; the supervisor gains admin access.
select public.team_update(current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000000d2',
                          'Ada Obi', 'front_desk', false, true, false, false);
select public.team_update(current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000000d3',
                          null, 'supervisor', false, true, true, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
do $$
declare d uuid := current_setting('test.d')::uuid;
begin
  if private.works_desk(d) then raise exception 'FAIL 3: desk taken away, still works the desk'; end if;
  if not private.sees_guests(d) then raise exception 'FAIL 3: guests tick kept, cannot see guests'; end if;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
do $$
declare d uuid := current_setting('test.d')::uuid;
begin
  if not private.is_admin(d) or not private.works_desk(d) then
    raise exception 'FAIL 3: admin access given, but not admin';
  end if;
  -- With admin access they invite too.
  perform public.team_invite_person(d, 'bar-d@test.amara', 'Tunde Bello', 'bar',
                                    false, false, false, false);
end $$;
reset role;
do $$
begin
  if (select full_name from public.venue_members
      where user_id = '00000000-0000-0000-0000-0000000000d2') <> 'Ada Obi' then
    raise exception 'FAIL 3: the new name was not kept';
  end if;
end $$;
\echo 'PASS 3: an admin changes the ticks, and access follows them'

-- ===== 4. Who may change whom ==================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
do $$
declare d uuid := current_setting('test.d')::uuid;
begin
  begin perform public.team_update(d, '00000000-0000-0000-0000-0000000000d3', null,
                                   'supervisor', true, true, true, true);
    raise exception 'FAIL 4: someone changed their own ticks';
  exception when insufficient_privilege then null; end;
  begin perform public.team_update(d, '00000000-0000-0000-0000-0000000000d4', null,
                                   'manager', false, false, false, false);
    raise exception 'FAIL 4: a supervisor changed a manager';
  exception when insufficient_privilege then null; end;
  begin perform public.team_update(d, '00000000-0000-0000-0000-0000000000d1', null,
                                   'front_desk', false, false, false, false);
    raise exception 'FAIL 4: someone changed the owner';
  exception when insufficient_privilege then null; end;
  begin perform public.team_update(d, '00000000-0000-0000-0000-0000000000d2', null,
                                   'manager', true, true, true, true);
    raise exception 'FAIL 4: a supervisor made someone a manager';
  exception when insufficient_privilege then null; end;
end $$;
-- Front desk, without admin access, changes nobody.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
do $$
begin
  perform public.team_update(current_setting('test.d')::uuid,
    '00000000-0000-0000-0000-0000000000d5', null, 'kitchen', true, true, true, true);
  raise exception 'FAIL 4: someone without admin access changed ticks';
exception when insufficient_privilege then null;
end $$;
-- Another venue's owner reaches nobody here.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
do $$
begin
  perform public.team_update(current_setting('test.d')::uuid,
    '00000000-0000-0000-0000-0000000000d5', null, 'kitchen', true, true, true, true);
  raise exception 'FAIL 4: another venue changed this team';
exception when invalid_parameter_value or insufficient_privilege then null;
end $$;
\echo 'PASS 4: nobody changes themselves, the owner, or a manager unless the owner'

-- ===== 5. Made manager: everything, whatever the ticks say =====================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select public.team_update(current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000000d2',
                          null, 'manager', false, false, false, false);
reset role;
do $$
begin
  if not exists (select 1 from public.venue_members
      where user_id = '00000000-0000-0000-0000-0000000000d2'
      and can_desk and can_guests and can_all and admin_access) then
    raise exception 'FAIL 5: a new manager was given less than everything';
  end if;
end $$;
\echo 'PASS 5: made manager, given everything'

-- ===== 6. Taken off: no access, whatever the ticks ============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select private.team_remove(current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000000d3');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
do $$
declare d uuid := current_setting('test.d')::uuid;
begin
  if private.is_admin(d) or private.sees_all(d) or private.sees_guests(d) or private.works_desk(d) then
    raise exception 'FAIL 6: taken off, but still had access';
  end if;
end $$;
\echo 'PASS 6: taken off means no access'

-- ===== 7. The team list shows names and ticks, only to who sees everything ====
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d5"}';
do $$
begin
  perform * from public.team_list(current_setting('test.d')::uuid);
  raise exception 'FAIL 7: kitchen without the everything tick saw the team';
exception when insufficient_privilege then null;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
do $$
begin
  if not exists (select 1 from public.team_list(current_setting('test.d')::uuid)
      where full_name = 'Chioma Eze' and can_desk and not can_all) then
    raise exception 'FAIL 7: the list did not show the name and ticks';
  end if;
end $$;
\echo 'PASS 7: the list shows names and ticks, to those who see everything'

rollback;
