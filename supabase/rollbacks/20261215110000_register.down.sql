-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261215110000_register.sql: no admin job, no register_venue, no
-- country, city or address. An admin becomes a manager, the nearest job
-- before this (both had everything).
drop function public.register_venue(text, text, text, text, text, text, text);
drop function private.register_venue(text, text, text, text, text, text, text);
alter table public.venues drop column country, drop column city, drop column address;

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
  if p_role = 'manager' and not private.has_role(p_venue_id, array['owner']) then
    raise exception 'Only the owner can do this for a manager' using errcode = '42501';
  end if;
end;
$$;
drop function private.is_top(uuid);

create or replace function private.job_ticks(p_role text, out desk boolean, out guests boolean,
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
  -- The owner and managers always have everything.
  if new.role in ('owner', 'manager') then
    new.can_desk := true; new.can_guests := true; new.can_all := true; new.admin_access := true;
  end if;
  return new;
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

update public.venue_members set role = 'manager' where role = 'admin';
update public.venue_invites set role = 'manager' where role = 'admin';
alter table public.venue_invites drop constraint venue_invites_role_check;
alter table public.venue_invites
  add constraint venue_invites_role_check
  check (role in ('manager', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));
alter table public.venue_members drop constraint venue_members_role_check;
alter table public.venue_members
  add constraint venue_members_role_check
  check (role in ('owner', 'manager', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));
