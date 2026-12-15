-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261215150000_positions.sql: no owner invites, no titles, no areas.
-- Owner invites are taken out first, because the old rule refuses them;
-- an owner who already joined stays owner.
drop function public.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[]);
drop function private.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[]);
drop function public.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[]);
drop function private.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[]);
drop function private.tidy_title(text);

drop function public.team_list(uuid);
drop function private.team_list(uuid);
create function private.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, full_name text, role text, admin_access boolean,
  can_desk boolean, can_guests boolean, can_all boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.sees_all(p_venue_id) then
    raise exception 'Only someone who sees everything can see the team'
      using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, m.full_name, m.role, m.admin_access,
           m.can_desk, m.can_guests, m.can_all, m.created_at, m.removed_at,
           m.user_id = (select auth.uid())
    from public.venue_members m join auth.users u on u.id = m.user_id
    where m.venue_id = p_venue_id
    order by m.removed_at is not null, m.created_at;
end;
$$;
create function public.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, full_name text, role text, admin_access boolean,
  can_desk boolean, can_guests boolean, can_all boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean
)
language sql security invoker set search_path = ''
as $$ select * from private.team_list(p_venue_id); $$;
revoke all on function private.team_list(uuid), public.team_list(uuid)
  from public, anon, authenticated;
grant execute on function private.team_list(uuid), public.team_list(uuid)
  to authenticated, service_role;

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
  t       record;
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
    select * into t from private.job_ticks(i.role);
    insert into public.venue_members (venue_id, user_id, role, admin_access, full_name,
                                      can_desk, can_guests, can_all)
    values (i.venue_id, v_user, i.role, i.admin_access, i.full_name,
            coalesce(i.can_desk, t.desk), coalesce(i.can_guests, t.guests),
            coalesce(i.can_all, t.see_all))
    on conflict (venue_id, user_id) do update
      set role = excluded.role, admin_access = excluded.admin_access,
          full_name = coalesce(excluded.full_name, public.venue_members.full_name),
          can_desk = excluded.can_desk, can_guests = excluded.can_guests,
          can_all = excluded.can_all,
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

create or replace function private.team_cancel_invite(p_invite_id uuid)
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
  t       record;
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
  select * into t from private.job_ticks(p_role);
  insert into public.venue_invites (venue_id, email, role, admin_access, invited_by,
                                    can_desk, can_guests, can_all)
  values (p_venue_id, v_email, p_role,
          t.admin or (p_role = 'supervisor' and coalesce(p_admin_access, false)),
          (select auth.uid()), t.desk, t.guests, t.see_all)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_invited', 'venue_invites', v_id::text);
  return v_id;
end;
$$;

drop function private.owner_may(uuid, uuid);

delete from public.venue_invites where role = 'owner';
alter table public.venue_invites drop constraint venue_invites_role_check;
alter table public.venue_invites
  add constraint venue_invites_role_check
  check (role in ('manager', 'admin', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));

create or replace function private.member_ticks()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  t record;
begin
  select * into t from private.job_ticks(new.role);
  new.can_desk   := coalesce(new.can_desk, t.desk);
  new.can_guests := coalesce(new.can_guests, t.guests);
  new.can_all    := coalesce(new.can_all, t.see_all);
  new.admin_access := new.admin_access or t.admin;
  -- The owner, managers and admins always have everything.
  if new.role in ('owner', 'manager', 'admin') then
    new.can_desk := true; new.can_guests := true; new.can_all := true; new.admin_access := true;
  end if;
  return new;
end;
$$;

alter table public.venue_members
  drop constraint venue_members_title_job, drop constraint venue_members_areas_job,
  drop column title, drop column areas;
alter table public.venue_invites
  drop constraint venue_invites_title_job, drop constraint venue_invites_areas_job,
  drop column title, drop column areas;
