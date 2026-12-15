-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215110000_register.sql: who registers, and where the venue is
-- (OPEN.md 46), with admin as a job of its own (OPEN.md 48).
--
--   venue_members.role, venue_invites.role   now also 'admin'
--   private.job_ticks, member_ticks          admin starts with everything,
--                                            like the owner and managers
--   is_admin, sees_all, sees_guests,         an admin always passes
--   works_desk
--   private.is_top                           the owner, or the person who
--                                            set the venue up
--   private.team_may                         managers and admins are dealt
--                                            with by the top person only
--   venues.country, city, address            where the venue is
--   register_venue                           set up a venue, saying who you
--                                            are: owner, manager or admin
--
-- Why: Anthony, 2026-12-15: the person who registers is asked if they are
-- the owner, the manager or the admin, "and because they have the admin
-- access they will be able to invite the others"; and "The admin can be a
-- job on its own now." Sign up asks the venue's name, hotel or restaurant,
-- then country, city and location, as Amara asks state and city. No phone
-- at sign up.
--
-- A manager or admin who set the venue up has no owner above them, so the
-- person who set it up deals with managers and admins, as the owner does.
--
-- Never: let anybody be made owner except by setting a venue up; let an
-- admin invited by somebody else change the person who set the venue up;
-- let one venue reach another's team.
-- =============================================================================

-- ===== 1. Admin is a job =======================================================
alter table public.venue_members drop constraint venue_members_role_check;
alter table public.venue_members
  add constraint venue_members_role_check
  check (role in ('owner', 'manager', 'admin', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));

-- The invite's job rule was written inside the column, so Postgres named
-- it; find it by what it says.
do $$
declare c text;
begin
  select conname into strict c from pg_constraint
  where conrelid = 'public.venue_invites'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%storekeeper%';
  execute format('alter table public.venue_invites drop constraint %I', c);
end;
$$;
alter table public.venue_invites
  add constraint venue_invites_role_check
  check (role in ('manager', 'admin', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));

-- ===== 2. An admin starts with everything, and keeps it ========================
create or replace function private.job_ticks(p_role text, out desk boolean, out guests boolean,
                                             out see_all boolean, out admin boolean)
language sql
immutable
set search_path = ''
as $$
  select p_role in ('owner', 'manager', 'admin', 'front_desk'),
         p_role in ('owner', 'manager', 'admin', 'supervisor', 'front_desk'),
         p_role in ('owner', 'manager', 'admin', 'supervisor'),
         p_role in ('owner', 'manager', 'admin')
$$;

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

-- ===== 3. Access: an admin always passes =======================================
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
      and (m.role in ('owner', 'manager', 'admin') or m.admin_access)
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
      and (m.role in ('owner', 'manager', 'admin') or m.admin_access or m.can_all)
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
      and (m.role in ('owner', 'manager', 'admin') or m.admin_access
           or m.can_all or m.can_guests)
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
      and (m.role in ('owner', 'manager', 'admin') or m.admin_access or m.can_desk)
  );
$$;

-- ===== 4. The top person: the owner, or whoever set the venue up ==============
create function private.is_top(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m join public.venues v on v.id = m.venue_id
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role = 'owner' or v.created_by = m.user_id)
  );
$$;
revoke all on function private.is_top(uuid) from public, anon, authenticated;
grant execute on function private.is_top(uuid) to authenticated, service_role;

-- p_role: the job the person has now, or will have. Raises when not allowed.
create or replace function private.team_may(p_venue_id uuid, p_role text)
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
  if p_role in ('manager', 'admin') and not private.is_top(p_venue_id) then
    raise exception 'Only the owner can do this for a manager or an admin' using errcode = '42501';
  end if;
end;
$$;

-- ===== 5. Where the venue is ===================================================
alter table public.venues
  add column country text check (country is null or char_length(btrim(country)) between 2 and 60),
  add column city    text check (city is null or char_length(btrim(city)) between 1 and 80),
  add column address text check (address is null or char_length(btrim(address)) between 1 and 160);

-- Changing them is for those with admin access (policy venues_update).
grant update (country, city, address) on public.venues to authenticated;

-- ===== 6. Register: set up a venue, saying who you are =========================
create function private.register_venue(
  p_name text, p_kind text, p_timezone text, p_role text,
  p_country text, p_city text, p_address text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := (select auth.uid());
  v_id      uuid;
  v_country text := nullif(btrim(coalesce(p_country, '')), '');
  v_city    text := nullif(btrim(coalesce(p_city, '')), '');
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
begin
  if p_role is null or p_role not in ('owner', 'manager', 'admin') then
    raise exception 'role' using errcode = '23514';
  end if;
  if v_country is null or char_length(v_country) not between 2 and 60 then
    raise exception 'country' using errcode = '23514';
  end if;
  if v_city is null or char_length(v_city) > 80 then
    raise exception 'city' using errcode = '23514';
  end if;
  if v_address is not null and char_length(v_address) > 160 then
    raise exception 'address' using errcode = '23514';
  end if;
  -- The venue, with its maker as owner (and its limits), as before.
  v_id := private.create_venue(p_name, p_kind, p_timezone);
  update public.venues set country = v_country, city = v_city, address = v_address
  where id = v_id;
  -- Then the maker's own job. The trigger keeps everything ticked.
  if p_role <> 'owner' then
    update public.venue_members set role = p_role
    where venue_id = v_id and user_id = v_user;
  end if;
  return v_id;
end;
$$;
create function public.register_venue(
  p_name text, p_kind text, p_timezone text, p_role text,
  p_country text, p_city text, p_address text
) returns uuid
language sql security invoker set search_path = ''
as $$ select private.register_venue(p_name, p_kind, p_timezone, p_role,
                                     p_country, p_city, p_address); $$;

revoke all on function private.register_venue(text, text, text, text, text, text, text)
  from public, anon, authenticated;
revoke all on function public.register_venue(text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function private.register_venue(text, text, text, text, text, text, text)
  to authenticated, service_role;
grant execute on function public.register_venue(text, text, text, text, text, text, text)
  to authenticated, service_role;
