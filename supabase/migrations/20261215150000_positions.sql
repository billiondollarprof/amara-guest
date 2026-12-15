-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215150000_positions.sql: inviting the owner, manager titles and
-- supervisor areas (OPEN.md 46 and 48).
--
--   venue_invites.role                 now also 'owner'
--   private.owner_may                  anyone with admin access may invite
--                                      the owner while the venue has none
--   team_invite, team_cancel_invite    use it for an owner invite
--   team_accept                        an owner invite makes an owner, once;
--                                      carries the title and the areas
--   venue_members.title,               a manager's title (General Manager,
--   venue_invites.title                Night Manager, or typed)
--   venue_members.areas,               a supervisor's areas (front desk,
--   venue_invites.areas                restaurant, kitchen, bar,
--                                      housekeeping, store, or whole)
--   team_invite_position,              invite and change with the title
--   team_update_position               and the areas
--   team_list                          returns the title and the areas
--
-- Why: Anthony, 2026-12-15: "Someone who has admin can invite the owner",
-- answering whether a manager or admin who set the venue up may invite the
-- real owner. And "On the manager design, yes": "Manager one, Manager two,
-- Manager three" become titles; "a supervisor is assigned maybe supervisor
-- for Kitchen, Bar, different areas".
--
-- The areas say where a supervisor works. What they can see stays the
-- access ticks, which the database checks; the screen sets the ticks from
-- the areas, and an admin may change them. A supervisor with no areas (from
-- before) is a whole venue supervisor.
--
-- Never: a second owner (one owner at a time, and never while an owner
-- invite waits); make anybody owner except by setting a venue up or by
-- accepting an owner invite; change or take off the owner; let one venue
-- reach another's team.
-- =============================================================================

-- ===== 1. Titles and areas =====================================================
alter table public.venue_members
  add column title text check (title is null or char_length(btrim(title)) between 2 and 60),
  add column areas text[] not null default '{}';
alter table public.venue_invites
  add column title text check (title is null or char_length(btrim(title)) between 2 and 60),
  add column areas text[] not null default '{}';

-- A title only on a manager; areas only on a supervisor, from the list, and
-- "whole" on its own.
alter table public.venue_members
  add constraint venue_members_title_job check (title is null or role = 'manager'),
  add constraint venue_members_areas_job check (
    areas <@ array['front_desk', 'restaurant', 'kitchen', 'bar', 'housekeeping', 'store',
                   'whole']::text[]
    and (cardinality(areas) = 0 or role = 'supervisor')
    and (not 'whole' = any (areas) or cardinality(areas) = 1)
  );
alter table public.venue_invites
  add constraint venue_invites_title_job check (title is null or role = 'manager'),
  add constraint venue_invites_areas_job check (
    areas <@ array['front_desk', 'restaurant', 'kitchen', 'bar', 'housekeeping', 'store',
                   'whole']::text[]
    and (cardinality(areas) = 0 or role = 'supervisor')
    and (not 'whole' = any (areas) or cardinality(areas) = 1)
  );

-- A new job drops what belonged to the old one, so changing a manager into
-- a supervisor never trips the rules above.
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
  if new.role <> 'manager' then new.title := null; end if;
  if new.role <> 'supervisor' then new.areas := '{}'; end if;
  return new;
end;
$$;

-- ===== 2. The owner may be invited =============================================
alter table public.venue_invites drop constraint venue_invites_role_check;
alter table public.venue_invites
  add constraint venue_invites_role_check
  check (role in ('owner', 'manager', 'admin', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));

-- Raises when the owner may not be invited, or their invite taken back.
-- p_invite_id: the owner invite being taken back, which does not count.
create function private.owner_may(p_venue_id uuid, p_invite_id uuid default null)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only someone with admin access can do this' using errcode = '42501';
  end if;
  if exists (select 1 from public.venue_members
             where venue_id = p_venue_id and role = 'owner' and removed_at is null) then
    raise exception 'has_owner' using errcode = '42501';
  end if;
  if p_invite_id is null and exists (
    select 1 from public.venue_invites i
    where i.venue_id = p_venue_id and i.role = 'owner' and private.invite_open(i)
  ) then
    raise exception 'owner_invited' using errcode = '23505';
  end if;
end;
$$;
revoke all on function private.owner_may(uuid, uuid) from public, anon, authenticated;
grant execute on function private.owner_may(uuid, uuid) to authenticated, service_role;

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
  -- One at a time per venue, so two admins cannot pass the limits together,
  -- nor invite two owners at once.
  perform 1 from public.venues where id = p_venue_id for update;
  if p_role = 'owner' then
    perform private.owner_may(p_venue_id);
  else
    perform private.team_may(p_venue_id, p_role);
  end if;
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
  if i.role = 'owner' then
    perform private.owner_may(i.venue_id, i.id);
  else
    perform private.team_may(i.venue_id, i.role);
  end if;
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

-- ===== 3. Joining: an owner invite makes an owner, once ========================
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
    -- An owner came another way meanwhile: this invite no longer stands.
    if i.role = 'owner' then
      perform 1 from public.venues where id = i.venue_id for update;
      if exists (select 1 from public.venue_members
                 where venue_id = i.venue_id and role = 'owner' and removed_at is null) then
        update public.venue_invites set cancelled_at = now() where id = i.id;
        continue;
      end if;
    end if;
    select * into t from private.job_ticks(i.role);
    insert into public.venue_members (venue_id, user_id, role, admin_access, full_name,
                                      can_desk, can_guests, can_all, title, areas)
    values (i.venue_id, v_user, i.role, i.admin_access, i.full_name,
            coalesce(i.can_desk, t.desk), coalesce(i.can_guests, t.guests),
            coalesce(i.can_all, t.see_all), i.title, i.areas)
    on conflict (venue_id, user_id) do update
      set role = excluded.role, admin_access = excluded.admin_access,
          full_name = coalesce(excluded.full_name, public.venue_members.full_name),
          can_desk = excluded.can_desk, can_guests = excluded.can_guests,
          can_all = excluded.can_all, title = excluded.title, areas = excluded.areas,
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

-- ===== 4. Invite and change, with the title and the areas ======================
-- A title is tidied: spaces trimmed, empty means none.
create function private.tidy_title(p_title text)
returns text
language sql
immutable
set search_path = ''
as $$ select nullif(btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')), '') $$;
revoke all on function private.tidy_title(text) from public, anon, authenticated;
grant execute on function private.tidy_title(text) to authenticated, service_role;

create function private.team_invite_position(
  p_venue_id uuid, p_email text, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean,
  p_title text, p_areas text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  v_id := private.team_invite_person(p_venue_id, p_email, p_full_name, p_role,
                                     p_desk, p_guests, p_all, p_admin);
  -- The rules on the table refuse a title or areas the job does not carry.
  update public.venue_invites
  set title = private.tidy_title(p_title), areas = coalesce(p_areas, '{}')
  where id = v_id;
  return v_id;
end;
$$;
create function public.team_invite_position(
  p_venue_id uuid, p_email text, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean,
  p_title text, p_areas text[]
) returns uuid
language sql security invoker set search_path = ''
as $$ select private.team_invite_position(p_venue_id, p_email, p_full_name, p_role,
                                           p_desk, p_guests, p_all, p_admin,
                                           p_title, p_areas); $$;

create function private.team_update_position(
  p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean,
  p_title text, p_areas text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Nobody is made owner here: only by setting a venue up or an invite.
  if p_role = 'owner' then
    raise exception 'Nobody changes the owner' using errcode = '42501';
  end if;
  perform private.team_update(p_venue_id, p_user_id, p_full_name, p_role,
                              p_desk, p_guests, p_all, p_admin);
  -- A new job drops what belonged to the old one, as the trigger does.
  update public.venue_members
  set title = case when p_role = 'manager' then private.tidy_title(p_title) end,
      areas = case when p_role = 'supervisor' then coalesce(p_areas, '{}') else '{}' end
  where venue_id = p_venue_id and user_id = p_user_id;
end;
$$;
create function public.team_update_position(
  p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean,
  p_title text, p_areas text[]
) returns void
language sql security invoker set search_path = ''
as $$ select private.team_update_position(p_venue_id, p_user_id, p_full_name, p_role,
                                           p_desk, p_guests, p_all, p_admin,
                                           p_title, p_areas); $$;

-- ===== 5. The team list, with titles and areas =================================
drop function public.team_list(uuid);
drop function private.team_list(uuid);
create function private.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, full_name text, role text, admin_access boolean,
  can_desk boolean, can_guests boolean, can_all boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean,
  title text, areas text[]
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
           m.user_id = (select auth.uid()), m.title, m.areas
    from public.venue_members m join auth.users u on u.id = m.user_id
    where m.venue_id = p_venue_id
    order by m.removed_at is not null, m.created_at;
end;
$$;
create function public.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, full_name text, role text, admin_access boolean,
  can_desk boolean, can_guests boolean, can_all boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean,
  title text, areas text[]
)
language sql security invoker set search_path = ''
as $$ select * from private.team_list(p_venue_id); $$;

-- ===== 6. Rights ===============================================================
revoke all on function
  private.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[]),
  public.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[]),
  private.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[]),
  public.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[]),
  private.team_list(uuid), public.team_list(uuid)
  from public, anon, authenticated;
grant execute on function
  private.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[]),
  public.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[]),
  private.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[]),
  public.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[]),
  private.team_list(uuid), public.team_list(uuid)
  to authenticated, service_role;
