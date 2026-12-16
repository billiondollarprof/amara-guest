-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 020_team.sql: the team and invites (BUILD A.2, A.3). Admin access invites,
-- changes and takes off; nobody touches the owner or themselves; only the
-- owner deals with managers; an invite waits for its own email only; one
-- venue never reaches another's team. Made up venues only; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara'),
  ('00000000-0000-0000-0000-0000000000b2', 'manager-b@test.amara'),
  ('00000000-0000-0000-0000-0000000000b3', 'super-b@test.amara'),
  ('00000000-0000-0000-0000-0000000000b4', 'desk-b@test.amara'),
  ('00000000-0000-0000-0000-0000000000b5', 'New.Person@Test.Amara'),
  ('00000000-0000-0000-0000-0000000000b6', 'late-b@test.amara'),
  ('00000000-0000-0000-0000-0000000000b7', 'adminsup-b@test.amara'),
  ('00000000-0000-0000-0000-0000000000c1', 'owner-c@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '101');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select set_config('test.c', public.create_venue('Hotel C')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role, admin_access) values
  (current_setting('test.b')::uuid, '00000000-0000-0000-0000-0000000000b2', 'manager', false),
  (current_setting('test.b')::uuid, '00000000-0000-0000-0000-0000000000b3', 'supervisor', false),
  (current_setting('test.b')::uuid, '00000000-0000-0000-0000-0000000000b4', 'front_desk', false),
  (current_setting('test.b')::uuid, '00000000-0000-0000-0000-0000000000b7', 'supervisor', true);

-- ===== 1. Who may invite, and what =============================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.inv', public.team_invite(current_setting('test.b')::uuid,
  '  New.Person@Test.Amara ', 'front_desk')::text, true);
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  if (select email from public.venue_invites where id = current_setting('test.inv')::uuid)
     <> 'new.person@test.amara' then
    raise exception 'FAIL 1: the email was not kept trimmed and in small letters';
  end if;
  begin perform public.team_invite(b, 'new.person@test.amara', 'bar');
    raise exception 'FAIL 1: a second open invite for one email';
  exception when unique_violation then null; end;
  begin perform public.team_invite(b, 'desk-b@test.amara', 'bar');
    raise exception 'FAIL 1: someone already on the team was invited';
  exception when unique_violation then null; end;
  begin perform public.team_invite(b, 'not an email', 'bar');
    raise exception 'FAIL 1: "not an email" was taken';
  exception when check_violation then null; end;
  begin perform public.team_invite(b, 'boss@test.amara', 'owner');
    raise exception 'FAIL 1: somebody was invited as owner';
  exception when insufficient_privilege then null; end;
  begin perform public.team_invite(b, 'boss@test.amara', 'chief');
    raise exception 'FAIL 1: a made up job was taken';
  exception when check_violation then null; end;
  -- Admin access only ever goes with supervisor.
  perform public.team_invite(b, 'bar-b@test.amara', 'bar', true);
  if (select admin_access from public.venue_invites where email = 'bar-b@test.amara') then
    raise exception 'FAIL 1: bar was given admin access';
  end if;
  -- The owner may invite a manager.
  perform public.team_invite(b, 'manager2-b@test.amara', 'manager');
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  begin perform public.team_invite(b, 'manager3-b@test.amara', 'manager');
    raise exception 'FAIL 1: a manager invited a manager';
  exception when insufficient_privilege then null; end;
  perform public.team_invite(b, 'kitchen-b@test.amara', 'kitchen');
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b7"}';
select public.team_invite(current_setting('test.b')::uuid, 'house-b@test.amara', 'housekeeping');
do $$
declare
  b uuid := current_setting('test.b')::uuid;
  who text;
begin
  foreach who in array array['00000000-0000-0000-0000-0000000000b3',
                              '00000000-0000-0000-0000-0000000000b4',
                              '00000000-0000-0000-0000-0000000000c1'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
    begin perform public.team_invite(b, 'x-' || right(who, 2) || '@test.amara', 'bar');
      raise exception 'FAIL 1: % invited someone without admin access', who;
    exception when insufficient_privilege then null; end;
  end loop;
end $$;
\echo 'PASS 1: admin access invites, by the rules, and nobody else'

-- ===== 2. Invites: who reads them, and nobody writes them directly ============
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4"}', true);
  if exists (select 1 from public.venue_invites where venue_id = b) then
    raise exception 'FAIL 2: front desk reads the invites';
  end if;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
  if exists (select 1 from public.venue_invites where venue_id = b) then
    raise exception 'FAIL 2: another hotel reads the invites';
  end if;
  begin
    insert into public.venue_invites (venue_id, email, role) values (b, 'sneak@test.amara', 'manager');
    raise exception 'FAIL 2: an invite was written directly';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3"}', true);
  if (select count(*) from public.venue_invites where venue_id = b) <> 5 then
    raise exception 'FAIL 2: the supervisor does not see the 5 invites';
  end if;
end $$;
\echo 'PASS 2: owner, manager and supervisor read the invites; nobody writes them directly'

-- ===== 3. Joining: only the invited email, only while the invite is open ======
reset role;
-- An invite from 15 days ago has run out.
insert into public.venue_invites (venue_id, email, role, invited_at)
values (current_setting('test.b')::uuid, 'late-b@test.amara', 'bar', now() - interval '15 days');
set local role authenticated;
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b6"}', true);
  if public.team_accept() <> 0 or private.is_member(b) then
    raise exception 'FAIL 3: an invite from 15 days ago was taken';
  end if;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
  if public.team_accept() <> 0 or private.is_member(b) then
    raise exception 'FAIL 3: someone joined on another email''s invite';
  end if;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b5"}', true);
  if public.team_accept() <> 1 then
    raise exception 'FAIL 3: the invited person did not join';
  end if;
  if not private.has_role(b, array['front_desk']) then
    raise exception 'FAIL 3: they joined without the job they were invited to';
  end if;
  if public.team_accept() <> 0 then
    raise exception 'FAIL 3: one invite was taken twice';
  end if;
end $$;
reset role;
do $$
begin
  if (select accepted_at from public.venue_invites where id = current_setting('test.inv')::uuid) is null then
    raise exception 'FAIL 3: the invite was not marked as taken';
  end if;
end $$;
set local role authenticated;
\echo 'PASS 3: an invite is taken once, by its own email, within 14 days'

-- ===== 4. The team list ========================================================
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  if (select count(*) from public.team_list(b)) <> 6
     or (select count(*) from public.team_list(b) where is_me) <> 1
     or not exists (select 1 from public.team_list(b) where email = 'desk-b@test.amara') then
    raise exception 'FAIL 4: the owner does not see the team of 6';
  end if;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4"}', true);
  begin perform public.team_list(b);
    raise exception 'FAIL 4: front desk read the team';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
  begin perform public.team_list(b);
    raise exception 'FAIL 4: another hotel read the team';
  exception when insufficient_privilege then null; end;
end $$;
\echo 'PASS 4: the team list is for owner, manager and supervisor only'

-- ===== 5. Changing a job =======================================================
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  perform public.team_change(b, '00000000-0000-0000-0000-0000000000b3', 'supervisor', true);
  perform public.team_change(b, '00000000-0000-0000-0000-0000000000b4', 'front_desk', true);
  if not (select admin_access from public.venue_members
          where venue_id = b and user_id = '00000000-0000-0000-0000-0000000000b3')
     or (select admin_access from public.venue_members
         where venue_id = b and user_id = '00000000-0000-0000-0000-0000000000b4') then
    raise exception 'FAIL 5: admin access went to the wrong job';
  end if;
  begin perform public.team_change(b, '00000000-0000-0000-0000-0000000000b1', 'bar');
    raise exception 'FAIL 5: the owner changed their own job';
  exception when insufficient_privilege then null; end;
  begin perform public.team_change(b, '00000000-0000-0000-0000-0000000000b4', 'owner');
    raise exception 'FAIL 5: someone was made owner';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2"}', true);
  begin perform public.team_change(b, '00000000-0000-0000-0000-0000000000b1', 'bar');
    raise exception 'FAIL 5: a manager changed the owner';
  exception when insufficient_privilege then null; end;
  begin perform public.team_change(b, '00000000-0000-0000-0000-0000000000b4', 'manager');
    raise exception 'FAIL 5: a manager made a manager';
  exception when insufficient_privilege then null; end;
  perform public.team_change(b, '00000000-0000-0000-0000-0000000000b4', 'bar');
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b7"}', true);
  begin perform public.team_change(b, '00000000-0000-0000-0000-0000000000b2', 'bar');
    raise exception 'FAIL 5: a supervisor with admin access changed a manager';
  exception when insufficient_privilege then null; end;
  perform public.team_change(b, '00000000-0000-0000-0000-0000000000b4', 'front_desk');
  -- Only the "not themselves" rule stops these: a supervisor with admin
  -- access may change other supervisors.
  begin perform public.team_change(b, '00000000-0000-0000-0000-0000000000b7', 'front_desk');
    raise exception 'FAIL 5: a supervisor changed their own job';
  exception when insufficient_privilege then null; end;
  begin perform private.team_remove(b, '00000000-0000-0000-0000-0000000000b7');
    raise exception 'FAIL 5: a supervisor took themselves off';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
  begin perform public.team_change(b, '00000000-0000-0000-0000-0000000000b4', 'bar');
    raise exception 'FAIL 5: another hotel changed a job';
  exception when insufficient_privilege or invalid_parameter_value then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  if not exists (select 1 from public.venue_members where venue_id = b
                 and user_id = '00000000-0000-0000-0000-0000000000b4' and role = 'front_desk') then
    raise exception 'FAIL 5: the job did not end as front desk';
  end if;
end $$;
\echo 'PASS 5: jobs change by the rules; nobody touches the owner or themselves'

-- ===== 6. Taking someone off, and putting them back ============================
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2"}', true);
  perform private.team_remove(b, '00000000-0000-0000-0000-0000000000b4');
  begin perform private.team_remove(b, '00000000-0000-0000-0000-0000000000b4');
    raise exception 'FAIL 6: taken off twice';
  exception when invalid_parameter_value then null; end;
  begin perform public.team_change(b, '00000000-0000-0000-0000-0000000000b4', 'bar');
    raise exception 'FAIL 6: the job of someone taken off was changed';
  exception when invalid_parameter_value then null; end;
  begin perform private.team_remove(b, '00000000-0000-0000-0000-0000000000b1');
    raise exception 'FAIL 6: a manager took the owner off';
  exception when insufficient_privilege then null; end;
  begin perform private.team_remove(b, '00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL 6: a manager took themselves off';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4"}', true);
  if private.is_member(b) or exists (select 1 from public.rooms where venue_id = b)
     or exists (select 1 from public.venues where id = b) then
    raise exception 'FAIL 6: someone taken off still reaches the venue';
  end if;
  if (select array_agg(venue_name) from public.team_gone()) <> array['Hotel B'] then
    raise exception 'FAIL 6: they are not told which venue took them off';
  end if;

  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  if (select removed_at from public.team_list(b)
      where user_id = '00000000-0000-0000-0000-0000000000b4') is null then
    raise exception 'FAIL 6: the record of who was taken off is gone';
  end if;
  perform public.team_restore(b, '00000000-0000-0000-0000-0000000000b4');
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4"}', true);
  if not private.has_role(b, array['front_desk']) or exists (select 1 from public.team_gone()) then
    raise exception 'FAIL 6: putting them back did not give their job back';
  end if;
end $$;
\echo 'PASS 6: taken off means no access, kept on record, and Put back works'

-- ===== 7. Invited again after being taken off: back with the new job ==========
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
  perform private.team_remove(b, '00000000-0000-0000-0000-0000000000b4');
  perform public.team_invite(b, 'desk-b@test.amara', 'supervisor', true);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4"}', true);
  if public.team_accept() <> 1 then
    raise exception 'FAIL 7: invited again, they did not join';
  end if;
  if not private.is_admin(b) then
    raise exception 'FAIL 7: invited again, they did not come back as a supervisor with admin access';
  end if;
end $$;
\echo 'PASS 7: invited again after being taken off, back with the new job'

-- ===== 8. Taking an invite back ================================================
do $$
declare
  b uuid := current_setting('test.b')::uuid;
  i uuid := (select id from public.venue_invites where venue_id = b and email = 'bar-b@test.amara');
  m uuid := (select id from public.venue_invites where venue_id = b and email = 'manager2-b@test.amara');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3"}', true);
  if not private.is_admin(b) then raise exception 'FAIL 8: setup, b3 should have admin access'; end if;
  begin perform public.team_cancel_invite(m);
    raise exception 'FAIL 8: a supervisor took back the owner''s manager invite';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
  begin perform public.team_cancel_invite(i);
    raise exception 'FAIL 8: another hotel took an invite back';
  exception when invalid_parameter_value then null; end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3"}', true);
  perform public.team_cancel_invite(i);
  begin perform public.team_cancel_invite(i);
    raise exception 'FAIL 8: an invite was taken back twice';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b8', 'bar-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b8"}';
do $$
begin
  if public.team_accept() <> 0 then
    raise exception 'FAIL 8: an invite taken back still let them in';
  end if;
end $$;
\echo 'PASS 8: an invite taken back lets nobody in'

-- ===== 9. The log names the record, never the person; 30 invites an hour =====
reset role;
do $$
declare b uuid := current_setting('test.b')::uuid;
begin
  if (select count(*) from public.activity_log where venue_id = b
      and action in ('member_invited', 'member_joined', 'member_changed',
                     'member_removed', 'member_restored', 'invite_cancelled')) < 15 then
    raise exception 'FAIL 9: the team changes are not all in the log';
  end if;
  if exists (select 1 from public.activity_log where venue_id = b and record_id like '%@%') then
    raise exception 'FAIL 9: an email reached the log';
  end if;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
do $$
declare n int := 0;
begin
  begin
    for k in 1..31 loop
      n := k;
      perform public.team_invite(current_setting('test.c')::uuid, 'many' || k || '@test.amara', 'bar');
    end loop;
    raise exception 'FAIL 9: 31 invites in an hour were taken';
  exception when check_violation then
    if n <> 31 then raise exception 'FAIL 9: refused at % instead of 31', n; end if;
  end;
end $$;
\echo 'PASS 9: every change is logged by record, and 30 invites an hour at most'

rollback;
