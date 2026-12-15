-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261215090000_invite_ticks.sql: back to access by job alone.
drop function public.team_list(uuid);
drop function private.team_list(uuid);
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
revoke all on function private.team_list(uuid), public.team_list(uuid) from public, anon, authenticated;
grant execute on function private.team_list(uuid), public.team_list(uuid) to authenticated, service_role;

drop function public.team_update(uuid, uuid, text, text, boolean, boolean, boolean, boolean);
drop function private.team_update(uuid, uuid, text, text, boolean, boolean, boolean, boolean);
drop function public.team_invite_person(uuid, text, text, text, boolean, boolean, boolean, boolean);
drop function private.team_invite_person(uuid, text, text, text, boolean, boolean, boolean, boolean);

-- The functions as they were (20261215050000, 20261215070000).
create or replace function private.team_invite(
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

create or replace function private.team_accept()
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

create or replace function private.team_change(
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

create or replace function private.is_admin(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id
      and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role in ('owner', 'manager') or (m.role = 'supervisor' and m.admin_access))
  );
$$;

create or replace function private.sees_all(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(p_venue_id, array['owner', 'manager', 'supervisor'])
$$;

create or replace function private.sees_guests(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(p_venue_id, array['owner', 'manager', 'supervisor', 'front_desk'])
$$;

create or replace function private.works_desk(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin(p_venue_id)
      or private.has_role(p_venue_id, array['front_desk'])
$$;

drop trigger venue_members_ticks on public.venue_members;
drop function private.member_ticks();
update public.venue_members set admin_access = false where role <> 'supervisor';
alter table public.venue_members
  drop column full_name, drop column can_desk, drop column can_guests, drop column can_all;
alter table public.venue_members
  add constraint venue_members_admin_access_check
  check (not admin_access or role = 'supervisor');
update public.venue_invites set admin_access = false where role <> 'supervisor';
alter table public.venue_invites
  drop column full_name, drop column can_desk, drop column can_guests, drop column can_all;
alter table public.venue_invites
  add constraint venue_invites_admin_access_check
  check (not admin_access or role = 'supervisor');
drop function private.job_ticks(text);
