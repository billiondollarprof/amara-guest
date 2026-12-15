-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215070000_team.sql: the team at a venue, and invites (BUILD A.2, A.3).
--
--   venue_invites        an email and a job, waiting for that person to sign in
--   team_invite          admin access: invite an email to a job
--   team_cancel_invite   admin access: take an invite back
--   team_accept          the signed in person: join every venue that invited
--                        their email (the app calls it before loading venues)
--   team_list            owner, manager, supervisor: who works here, with
--                        their email, job, and whether taken off
--   team_change          admin access: change a job, or a supervisor's admin
--                        access
--   team_remove          admin access: take someone off (kept on record)
--   team_restore         admin access: put them back
--   team_gone            the signed in person: venues they were taken off,
--                        so the app can say so instead of "set up a venue"
--
-- Who may change whom: nobody changes the owner, or themselves; only the
-- owner adds, changes or takes off a manager; nobody is invited or made
-- owner. Email is who a person is (Anthony, 2026-12-15): the sign in code
-- proves the email, so an invite waits for whoever signs in with it.
--
-- Why: Anthony, 2026-12-15: "Admin is the one who can ... remove, and ...
-- the records are still inside there, so the owner can still see
-- everything." The email saying "you are invited" comes when Amara Guest
-- has its own sender (RESEND key and the domain); until then the admin
-- tells the person, and the invite works the same.
--
-- Never: delete a team member's row; let one venue's admin reach another
-- venue's team; let a removed person keep access; show an email to a job
-- that does not run the venue.
-- =============================================================================

-- ===== 1. Invites ==============================================================
create table public.venue_invites (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references public.venues (id) on delete cascade,
  email         text not null
                check (email = lower(email) and char_length(email) between 3 and 254
                       and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  role          text not null
                check (role in ('manager', 'supervisor', 'front_desk',
                                'kitchen', 'bar', 'storekeeper', 'housekeeping')),
  admin_access  boolean not null default false check (not admin_access or role = 'supervisor'),
  invited_by    uuid references auth.users (id) on delete set null,
  invited_at    timestamptz not null default now(),
  accepted_at   timestamptz,
  accepted_by   uuid references auth.users (id) on delete set null,
  cancelled_at  timestamptz,
  cancelled_by  uuid references auth.users (id) on delete set null
);
-- One open invite for an email at a venue.
create unique index venue_invites_open_idx on public.venue_invites (venue_id, email)
  where accepted_at is null and cancelled_at is null;
create index venue_invites_email_idx on public.venue_invites (email)
  where accepted_at is null and cancelled_at is null;

revoke all on public.venue_invites from public, anon, authenticated;
alter table public.venue_invites enable row level security;
grant select on public.venue_invites to authenticated;
grant select, insert, update on public.venue_invites to service_role;

-- Owner, manager and supervisor see the invites; changes go through the
-- functions below.
create policy venue_invites_read on public.venue_invites
  for select to authenticated
  using ((select private.sees_all(venue_id)));

-- An invite waits 14 days.
create function private.invite_open(i public.venue_invites)
returns boolean
language sql
stable
set search_path = ''
as $$
  select i.accepted_at is null and i.cancelled_at is null
     and i.invited_at > now() - interval '14 days'
$$;
revoke all on function private.invite_open(public.venue_invites) from public, anon, authenticated;
grant execute on function private.invite_open(public.venue_invites) to authenticated, service_role;

-- ===== 2. Who may change whom ==================================================
-- p_role: the job the person has now, or will have. Raises when not allowed.
create function private.team_may(p_venue_id uuid, p_role text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only the owner, a manager or a supervisor with admin access can do this'
      using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'Nobody changes the owner' using errcode = '42501';
  end if;
  if p_role = 'manager' and not private.has_role(p_venue_id, array['owner']) then
    raise exception 'Only the owner can do this for a manager' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.team_may(uuid, text) from public, anon, authenticated;
grant execute on function private.team_may(uuid, text) to authenticated, service_role;

-- ===== 3. Invite, and take an invite back ======================================
create function private.team_invite(
  p_venue_id uuid, p_email text, p_role text, p_admin_access boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id    uuid;
begin
  perform private.team_may(p_venue_id, p_role);
  -- One at a time per venue, so two admins cannot pass the limits together.
  perform 1 from public.venues where id = p_venue_id for update;
  if exists (
    select 1 from public.venue_members m join auth.users u on u.id = m.user_id
    where m.venue_id = p_venue_id and m.removed_at is null and lower(u.email) = v_email
  ) then
    raise exception 'already_on_team' using errcode = '23505';
  end if;
  -- An old invite that ran out makes way for the new one.
  update public.venue_invites i set cancelled_at = now(), cancelled_by = (select auth.uid())
  where i.venue_id = p_venue_id and i.email = v_email
    and i.accepted_at is null and i.cancelled_at is null and not private.invite_open(i);
  if (select count(*) from public.venue_invites
      where venue_id = p_venue_id and invited_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many_invites' using errcode = '23514';
  end if;
  insert into public.venue_invites (venue_id, email, role, admin_access, invited_by)
  values (p_venue_id, v_email, p_role, (p_role = 'supervisor' and coalesce(p_admin_access, false)),
          (select auth.uid()))
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_invited', 'venue_invites', v_id::text);
  return v_id;
end;
$$;
create function public.team_invite(
  p_venue_id uuid, p_email text, p_role text, p_admin_access boolean default false
) returns uuid
language sql security invoker set search_path = ''
as $$ select private.team_invite(p_venue_id, p_email, p_role, p_admin_access); $$;

create function private.team_cancel_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.venue_invites%rowtype;
begin
  select * into i from public.venue_invites where id = p_invite_id for update;
  if not found or not private.is_member(i.venue_id) then
    raise exception 'not here' using errcode = '22023';
  end if;
  perform private.team_may(i.venue_id, i.role);
  if i.accepted_at is not null or i.cancelled_at is not null then
    raise exception 'not open' using errcode = '22023';
  end if;
  update public.venue_invites
  set cancelled_at = now(), cancelled_by = (select auth.uid())
  where id = p_invite_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (i.venue_id, (select auth.uid()), 'invite_cancelled', 'venue_invites', i.id::text);
end;
$$;
create function public.team_cancel_invite(p_invite_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.team_cancel_invite(p_invite_id); $$;

-- ===== 4. Joining: the invited person signs in =================================
-- Every open invite for the signed in person's email. A person taken off
-- and invited again comes back with the new job. Returns how many joined.
create function private.team_accept()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_email text;
  i       public.venue_invites%rowtype;
  n       int := 0;
begin
  if v_user is null then return 0; end if;
  select lower(email) into v_email from auth.users where id = v_user;
  if v_email is null then return 0; end if;
  for i in
    select * from public.venue_invites v
    where v.email = v_email and private.invite_open(v)
    order by v.invited_at
    for update
  loop
    insert into public.venue_members (venue_id, user_id, role, admin_access)
    values (i.venue_id, v_user, i.role, i.admin_access)
    on conflict (venue_id, user_id) do update
      set role = excluded.role, admin_access = excluded.admin_access,
          removed_at = null, removed_by = null
      -- Already on the team (the owner, say): nothing changes.
      where public.venue_members.removed_at is not null;
    update public.venue_invites set accepted_at = now(), accepted_by = v_user where id = i.id;
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (i.venue_id, v_user, 'member_joined', 'venue_members', v_user::text);
    n := n + 1;
  end loop;
  return n;
end;
$$;
create function public.team_accept() returns int
language sql security invoker set search_path = ''
as $$ select private.team_accept(); $$;

-- ===== 5. The team list ========================================================
create function private.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, role text, admin_access boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.sees_all(p_venue_id) then
    raise exception 'Only the owner, a manager or a supervisor can see the team'
      using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, m.role, m.admin_access, m.created_at, m.removed_at,
           m.user_id = (select auth.uid())
    from public.venue_members m join auth.users u on u.id = m.user_id
    where m.venue_id = p_venue_id
    order by m.removed_at is not null, m.created_at;
end;
$$;
create function public.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, role text, admin_access boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean
)
language sql security invoker set search_path = ''
as $$ select * from private.team_list(p_venue_id); $$;

-- ===== 6. Change a job, take someone off, put them back ========================
-- The member's row, locked, after the checks every change shares.
create function private.team_member(p_venue_id uuid, p_user_id uuid)
returns public.venue_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.venue_members%rowtype;
begin
  select * into m from public.venue_members
  where venue_id = p_venue_id and user_id = p_user_id for update;
  if not found or not private.is_member(p_venue_id) then
    raise exception 'not here' using errcode = '22023';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'Nobody changes their own job or access' using errcode = '42501';
  end if;
  perform private.team_may(p_venue_id, m.role);
  return m;
end;
$$;
revoke all on function private.team_member(uuid, uuid) from public, anon, authenticated;
grant execute on function private.team_member(uuid, uuid) to authenticated, service_role;

create function private.team_change(
  p_venue_id uuid, p_user_id uuid, p_role text, p_admin_access boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.venue_members%rowtype;
begin
  m := private.team_member(p_venue_id, p_user_id);
  -- The new job has the same rule as the old one: only the owner makes a
  -- manager, and nobody is made owner.
  perform private.team_may(p_venue_id, p_role);
  if m.removed_at is not null then
    raise exception 'not open' using errcode = '22023';
  end if;
  update public.venue_members
  set role = p_role, admin_access = (p_role = 'supervisor' and coalesce(p_admin_access, false))
  where venue_id = p_venue_id and user_id = p_user_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_changed', 'venue_members', p_user_id::text);
end;
$$;
create function public.team_change(
  p_venue_id uuid, p_user_id uuid, p_role text, p_admin_access boolean default false
) returns void
language sql security invoker set search_path = ''
as $$ select private.team_change(p_venue_id, p_user_id, p_role, p_admin_access); $$;

create function private.team_remove(p_venue_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.venue_members%rowtype;
begin
  m := private.team_member(p_venue_id, p_user_id);
  if m.removed_at is not null then
    raise exception 'not open' using errcode = '22023';
  end if;
  update public.venue_members
  set removed_at = now(), removed_by = (select auth.uid())
  where venue_id = p_venue_id and user_id = p_user_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_removed', 'venue_members', p_user_id::text);
end;
$$;
create function public.team_remove(p_venue_id uuid, p_user_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.team_remove(p_venue_id, p_user_id); $$;

create function private.team_restore(p_venue_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.venue_members%rowtype;
begin
  m := private.team_member(p_venue_id, p_user_id);
  if m.removed_at is null then
    raise exception 'not open' using errcode = '22023';
  end if;
  update public.venue_members
  set removed_at = null, removed_by = null
  where venue_id = p_venue_id and user_id = p_user_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_restored', 'venue_members', p_user_id::text);
end;
$$;
create function public.team_restore(p_venue_id uuid, p_user_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.team_restore(p_venue_id, p_user_id); $$;

-- ===== 7. Taken off: what the person sees =====================================
-- The names of the venues the signed in person was taken off. Nothing else.
create function private.team_gone()
returns table (venue_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select v.name from public.venue_members m join public.venues v on v.id = m.venue_id
  where m.user_id = (select auth.uid()) and m.removed_at is not null
  order by m.removed_at desc
$$;
create function public.team_gone() returns table (venue_name text)
language sql security invoker set search_path = ''
as $$ select * from private.team_gone(); $$;

-- ===== 8. Rights ===============================================================
revoke all on function
  private.team_invite(uuid, text, text, boolean), public.team_invite(uuid, text, text, boolean),
  private.team_cancel_invite(uuid), public.team_cancel_invite(uuid),
  private.team_accept(), public.team_accept(),
  private.team_list(uuid), public.team_list(uuid),
  private.team_change(uuid, uuid, text, boolean), public.team_change(uuid, uuid, text, boolean),
  private.team_remove(uuid, uuid), public.team_remove(uuid, uuid),
  private.team_restore(uuid, uuid), public.team_restore(uuid, uuid),
  private.team_gone(), public.team_gone()
  from public, anon, authenticated;
grant execute on function
  private.team_invite(uuid, text, text, boolean), public.team_invite(uuid, text, text, boolean),
  private.team_cancel_invite(uuid), public.team_cancel_invite(uuid),
  private.team_accept(), public.team_accept(),
  private.team_list(uuid), public.team_list(uuid),
  private.team_change(uuid, uuid, text, boolean), public.team_change(uuid, uuid, text, boolean),
  private.team_remove(uuid, uuid), public.team_remove(uuid, uuid),
  private.team_restore(uuid, uuid), public.team_restore(uuid, uuid),
  private.team_gone(), public.team_gone()
  to authenticated, service_role;
