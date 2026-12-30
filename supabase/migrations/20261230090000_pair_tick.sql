-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261230090000_pair_tick.sql: who may pair a TV, as a tick of its own.
--
--   can_pair on the team and on invites   "Pair TVs". Front desk starts with
--                                         it; admins and managers always may
--   private.may_pair                      the one question every pairing asks
--   team_accept, team_list, team_invite_position, team_update_position
--                                         carry the tick, as they do the others
--
-- Why: Anthony, 2026-12-30: "it's also good that the front desk can pair a
-- TV", and admin may give it to anybody else, a housekeeper for example.
--
-- A page still open from before sends no tick (p_pair null): an invite then
-- takes the job's own, and a change keeps what the person has.
--
-- Never: let this tick do anything but pair and name TVs. Taking a TV off a
-- room stays with admin access (20261230100000_many_tvs.sql).
-- =============================================================================

-- ===== 1. The tick, and the jobs that start with it ===========================
create function private.job_pairs(p_role text)
returns boolean
language sql
immutable
set search_path = ''
as $$ select p_role in ('front_desk', 'manager', 'admin') $$;

alter table public.venue_members add column can_pair boolean;
update public.venue_members set can_pair = private.job_pairs(role);
alter table public.venue_members alter column can_pair set not null;
-- Null on an invite: the job decides when the person joins.
alter table public.venue_invites add column can_pair boolean;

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
  -- A new job starts with that job's own answer on pairing. Somebody coming
  -- back after being taken off has just been given theirs by the invite.
  if tg_op = 'UPDATE' and new.role <> old.role and old.removed_at is null then
    new.can_pair := null;
  end if;
  new.can_pair := coalesce(new.can_pair, private.job_pairs(new.role));
  -- The owner, managers and admins always have everything.
  if new.role in ('owner', 'manager', 'admin') then
    new.can_desk := true; new.can_guests := true; new.can_all := true; new.admin_access := true;
    new.can_pair := true;
  end if;
  if new.role <> 'manager' then new.title := null; end if;
  if new.role <> 'supervisor' then new.areas := '{}'; end if;
  return new;
end;
$$;

-- ===== 2. May this person pair a TV here? =====================================
create function private.may_pair(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin(p_venue_id) or exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null and m.can_pair
  );
$$;

-- ===== 3. Joining: the invite's tick, or the job's ============================
create or replace function private.team_accept()
returns integer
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
                                      can_desk, can_guests, can_all, can_pair, title, areas)
    values (i.venue_id, v_user, i.role, i.admin_access, i.full_name,
            coalesce(i.can_desk, t.desk), coalesce(i.can_guests, t.guests),
            coalesce(i.can_all, t.see_all), coalesce(i.can_pair, private.job_pairs(i.role)),
            i.title, i.areas)
    on conflict (venue_id, user_id) do update
      set role = excluded.role, admin_access = excluded.admin_access,
          full_name = coalesce(excluded.full_name, public.venue_members.full_name),
          can_desk = excluded.can_desk, can_guests = excluded.can_guests,
          can_all = excluded.can_all, can_pair = excluded.can_pair,
          title = excluded.title, areas = excluded.areas,
          removed_at = null, removed_by = null
      -- Already on the team: nothing changes.
      where public.venue_members.removed_at is not null;
    update public.venue_invites set accepted_at = now(), accepted_by = v_user where id = i.id;
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (i.venue_id, v_user, 'member_joined', 'venue_members', v_user::text);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ===== 4. Invite and change, with the tick ====================================
drop function public.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[]);
drop function private.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[]);
create function private.team_invite_position(
  p_venue_id uuid, p_email text, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean,
  p_title text, p_areas text[], p_pair boolean default null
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
  set title = private.tidy_title(p_title), areas = coalesce(p_areas, '{}'), can_pair = p_pair
  where id = v_id;
  return v_id;
end;
$$;
create function public.team_invite_position(
  p_venue_id uuid, p_email text, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean,
  p_title text, p_areas text[], p_pair boolean default null
) returns uuid
language sql security invoker set search_path = ''
as $$ select private.team_invite_position(p_venue_id, p_email, p_full_name, p_role,
                                           p_desk, p_guests, p_all, p_admin,
                                           p_title, p_areas, p_pair); $$;

drop function public.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[]);
drop function private.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[]);
create function private.team_update_position(
  p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text, p_desk boolean,
  p_guests boolean, p_all boolean, p_admin boolean, p_title text, p_areas text[],
  p_pair boolean default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.team_update(p_venue_id, p_user_id, p_full_name, p_role,
                              p_desk, p_guests, p_all, p_admin);
  -- A new job drops what belonged to the old one, as the trigger does.
  update public.venue_members
  set title = case when p_role = 'manager' then private.tidy_title(p_title) end,
      areas = case when p_role = 'supervisor' then coalesce(p_areas, '{}') else '{}' end,
      can_pair = p_role in ('manager', 'admin') or coalesce(p_pair, can_pair)
  where venue_id = p_venue_id and user_id = p_user_id;
end;
$$;
create function public.team_update_position(
  p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean,
  p_title text, p_areas text[], p_pair boolean default null
) returns void
language sql security invoker set search_path = ''
as $$ select private.team_update_position(p_venue_id, p_user_id, p_full_name, p_role,
                                           p_desk, p_guests, p_all, p_admin,
                                           p_title, p_areas, p_pair); $$;

-- ===== 5. The team list shows it ==============================================
drop function public.team_list(uuid);
drop function private.team_list(uuid);
create function private.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, full_name text, role text, admin_access boolean,
  can_desk boolean, can_guests boolean, can_all boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean,
  title text, areas text[], home_role text, can_pair boolean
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
           m.user_id = (select auth.uid()), m.title, m.areas, m.home_role, m.can_pair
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
  title text, areas text[], home_role text, can_pair boolean
)
language sql security invoker set search_path = ''
as $$ select * from private.team_list(p_venue_id); $$;

-- ===== 6. Rights ===============================================================
revoke all on function
  private.job_pairs(text), private.may_pair(uuid),
  private.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[], boolean),
  public.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[], boolean),
  private.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[], boolean),
  public.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[], boolean),
  private.team_list(uuid), public.team_list(uuid)
  from public, anon, authenticated;
grant execute on function
  private.job_pairs(text), private.may_pair(uuid),
  private.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[], boolean),
  public.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[], boolean),
  private.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[], boolean),
  public.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[], boolean),
  private.team_list(uuid), public.team_list(uuid)
  to authenticated, service_role;
