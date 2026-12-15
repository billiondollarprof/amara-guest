-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215090000_invite_ticks.sql: the invite the Rhema way (OPEN.md 45).
--
--   venue_members.full_name, can_desk, can_guests, can_all
--   venue_invites.full_name, can_desk, can_guests, can_all
--   private.job_ticks        the ticks a job starts with
--   team_invite_person       invite with a full name, a job and the ticks
--   team_update              change a person's name, job and ticks
--   team_list                now with the name and the ticks
--
-- The four access ticks, each person's own (Rhema's AccessTicks, studied):
--   can_desk      check guests in and out, take payments
--   can_guests    see guests, stays, payments and Private Opinions
--   can_all       see everything: the team and the activity log
--   admin_access  set up the venue, invite and change staff, remove things
-- Picking a job sets them; an admin may then change any one. Admin access
-- includes everything; seeing everything includes the guests.
--
-- The owner and every manager always have all four: only the owner deals
-- with managers, and nobody changes the owner (20261215070000_team.sql).
--
-- Why: Anthony, 2026-12-15: "the invite should be done the Rhema way", with
-- the Access ticks "set by the job and changeable" and stored per person.
--
-- Never: let a tick be the only guard on the screen (every check below is in
-- the database); give a removed person any access; let one venue's admin
-- reach another venue's team.
-- =============================================================================

-- ===== 1. The ticks a job starts with ==========================================
-- Returns desk, guests, all, admin. The same list is in shared/access.ts.
create function private.job_ticks(p_role text, out desk boolean, out guests boolean,
                                  out see_all boolean, out admin boolean)
language sql
immutable
set search_path = ''
as $$
  select p_role in ('owner', 'manager', 'front_desk'),
         p_role in ('owner', 'manager', 'supervisor', 'front_desk'),
         p_role in ('owner', 'manager', 'supervisor'),
         p_role in ('owner', 'manager')
$$;
revoke all on function private.job_ticks(text) from public, anon, authenticated;
grant execute on function private.job_ticks(text) to authenticated, service_role;

-- ===== 2. Names and ticks on the team and on invites ===========================
alter table public.venue_members
  add column full_name text check (full_name is null or char_length(btrim(full_name)) between 2 and 80),
  add column can_desk boolean,
  add column can_guests boolean,
  add column can_all boolean;
-- Any job may now be given admin access, tick by tick.
alter table public.venue_members drop constraint venue_members_admin_access_check;

update public.venue_members
set (can_desk, can_guests, can_all) =
      (select t.desk, t.guests, t.see_all from private.job_ticks(role) t),
    admin_access = admin_access or role in ('owner', 'manager');

-- A row added without ticks (a new owner, a test) gets its job's ticks.
create function private.member_ticks()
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
  -- The owner and managers always have everything.
  if new.role in ('owner', 'manager') then
    new.can_desk := true; new.can_guests := true; new.can_all := true; new.admin_access := true;
  end if;
  return new;
end;
$$;
revoke all on function private.member_ticks() from public, anon, authenticated;
create trigger venue_members_ticks before insert or update of role on public.venue_members
  for each row execute function private.member_ticks();

alter table public.venue_members
  alter column can_desk set not null,
  alter column can_guests set not null,
  alter column can_all set not null;

alter table public.venue_invites
  add column full_name text check (full_name is null or char_length(btrim(full_name)) between 2 and 80),
  add column can_desk boolean,
  add column can_guests boolean,
  add column can_all boolean;
-- Its old rule (admin access only with supervisor) was written inside the
-- column, so Postgres named it; find it by what it says.
do $$
declare c text;
begin
  select conname into strict c from pg_constraint
  where conrelid = 'public.venue_invites'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%admin_access%';
  execute format('alter table public.venue_invites drop constraint %I', c);
end;
$$;

-- ===== 3. Access reads the ticks ===============================================
create or replace function private.is_admin(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role in ('owner', 'manager') or m.admin_access)
  );
$$;

create or replace function private.sees_all(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role in ('owner', 'manager') or m.admin_access or m.can_all)
  );
$$;

create or replace function private.sees_guests(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role in ('owner', 'manager') or m.admin_access or m.can_all or m.can_guests)
  );
$$;

create or replace function private.works_desk(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role in ('owner', 'manager') or m.admin_access or m.can_desk)
  );
$$;

-- ===== 4. Invite with a name, a job and the ticks ==============================
create function private.team_invite_person(
  p_venue_id uuid, p_email text, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id   uuid;
  v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
begin
  if v_name is null or char_length(v_name) not between 2 and 80 then
    raise exception 'full_name' using errcode = '23514';
  end if;
  v_id := private.team_invite(p_venue_id, p_email, p_role, false);
  update public.venue_invites
  set full_name = v_name,
      can_desk = coalesce(p_desk, false), can_guests = coalesce(p_guests, false),
      can_all = coalesce(p_all, false), admin_access = coalesce(p_admin, false)
  where id = v_id;
  return v_id;
end;
$$;
create function public.team_invite_person(
  p_venue_id uuid, p_email text, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean
) returns uuid
language sql security invoker set search_path = ''
as $$ select private.team_invite_person(p_venue_id, p_email, p_full_name, p_role,
                                         p_desk, p_guests, p_all, p_admin); $$;

-- The old invite (job only): the job's own ticks, plus admin access for a
-- supervisor if asked, as before.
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

-- ===== 5. Joining keeps the name and the ticks the invite carried ==============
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

-- ===== 6. Change a person: name, job and ticks =================================
create function private.team_update(
  p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.venue_members%rowtype;
  v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
begin
  m := private.team_member(p_venue_id, p_user_id);
  perform private.team_may(p_venue_id, p_role);
  if m.removed_at is not null then
    raise exception 'not open' using errcode = '22023';
  end if;
  if v_name is not null and char_length(v_name) not between 2 and 80 then
    raise exception 'full_name' using errcode = '23514';
  end if;
  update public.venue_members
  set full_name = coalesce(v_name, full_name), role = p_role,
      can_desk = coalesce(p_desk, false), can_guests = coalesce(p_guests, false),
      can_all = coalesce(p_all, false), admin_access = coalesce(p_admin, false)
  where venue_id = p_venue_id and user_id = p_user_id;
  -- (A new manager is given everything by the trigger, venue_members_ticks.)
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_changed', 'venue_members', p_user_id::text);
end;
$$;
create function public.team_update(
  p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text,
  p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean
) returns void
language sql security invoker set search_path = ''
as $$ select private.team_update(p_venue_id, p_user_id, p_full_name, p_role,
                                  p_desk, p_guests, p_all, p_admin); $$;

-- The old change (job only): the new job's own ticks, plus admin access for
-- a supervisor if asked, as before.
create or replace function private.team_change(
  p_venue_id uuid, p_user_id uuid, p_role text, p_admin_access boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
begin
  select * into t from private.job_ticks(p_role);
  perform private.team_update(p_venue_id, p_user_id, null, p_role, t.desk, t.guests,
                              t.see_all,
                              t.admin or (p_role = 'supervisor' and coalesce(p_admin_access, false)));
end;
$$;

-- ===== 7. The team list, with names and ticks ==================================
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

-- ===== 8. Rights ===============================================================
revoke all on function
  private.team_invite_person(uuid, text, text, text, boolean, boolean, boolean, boolean),
  public.team_invite_person(uuid, text, text, text, boolean, boolean, boolean, boolean),
  private.team_update(uuid, uuid, text, text, boolean, boolean, boolean, boolean),
  public.team_update(uuid, uuid, text, text, boolean, boolean, boolean, boolean),
  private.team_list(uuid), public.team_list(uuid)
  from public, anon, authenticated;
grant execute on function
  private.team_invite_person(uuid, text, text, text, boolean, boolean, boolean, boolean),
  public.team_invite_person(uuid, text, text, text, boolean, boolean, boolean, boolean),
  private.team_update(uuid, uuid, text, text, boolean, boolean, boolean, boolean),
  public.team_update(uuid, uuid, text, text, boolean, boolean, boolean, boolean),
  private.team_list(uuid), public.team_list(uuid)
  to authenticated, service_role;
