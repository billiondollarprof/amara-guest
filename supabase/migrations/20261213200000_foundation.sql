-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261213200000_foundation.sql: venues, who works where, and the log.
--
-- What this is: the first tables of Amara Guest.
--   venues          a hotel or a restaurant
--   venue_members   who works at which venue, and as what
--   activity_log    every staff action, naming the record, never the guest
-- and the one rule every later table uses: is_member(venue_id).
--
-- Why: one database serves every hotel. Every table that holds a hotel's
-- data carries venue_id, and RLS (a database rule that decides who can see
-- which rows) lets a person see only the venues they belong to.
--
-- Never: grant anon anything here; write to these tables except through
-- the functions below; name a guest in activity_log.
-- =============================================================================

-- ===== 1. venues ==============================================================
create table public.venues (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(btrim(name)) between 1 and 120),
  kind            text not null default 'hotel' check (kind in ('hotel', 'restaurant')),
  timezone        text not null default 'Africa/Lagos',
  logo_path       text check (logo_path is null or char_length(logo_path) <= 300),
  wifi_name       text check (wifi_name is null or char_length(wifi_name) <= 64),
  wifi_password   text check (wifi_password is null or char_length(wifi_password) <= 64),
  breakfast_from  time,
  breakfast_to    time,
  checkout_time   time not null default '12:00',
  created_at      timestamptz not null default now(),
  created_by      uuid references auth.users (id) on delete set null
);

-- A timezone must be one Postgres knows, or the 07:00 message goes out at
-- the wrong hour. A check cannot look this up, so a trigger does.
create function public.venues_check_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown timezone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger venues_check_timezone
  before insert or update of timezone on public.venues
  for each row execute function public.venues_check_timezone();

-- ===== 2. venue_members =======================================================
create table public.venue_members (
  venue_id    uuid not null references public.venues (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null check (role in ('owner', 'manager', 'front_desk')),
  created_at  timestamptz not null default now(),
  primary key (venue_id, user_id)
);

-- "Which venues am I in" is the question every page asks first.
create index venue_members_user_idx on public.venue_members (user_id);

-- ===== 3. activity_log ========================================================
create table public.activity_log (
  id            bigint generated always as identity primary key,
  venue_id      uuid not null references public.venues (id) on delete cascade,
  actor_id      uuid references auth.users (id) on delete set null,
  action        text not null check (action ~ '^[a-z_]{1,40}$'),
  record_table  text check (record_table is null or record_table ~ '^[a-z_]{1,40}$'),
  record_id     text check (record_id is null or char_length(record_id) <= 64),
  at            timestamptz not null default now()
);

create index activity_log_venue_at_idx on public.activity_log (venue_id, at desc);

-- ===== 4. The isolation rule ==================================================
-- security definer (runs with the owner's rights) so the check itself is not
-- blocked by the RLS on venue_members. search_path is empty so nobody can
-- slip in a look-alike table.
create function public.is_member(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
  );
$$;

-- The same, but only for the roles named: owner and manager run the venue.
create function public.has_role(p_venue_id uuid, p_roles text[])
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
      and m.role = any (p_roles)
  );
$$;

-- ===== 5. Writing to the log ==================================================
-- The only way in. The actor is always the signed in person, never a value
-- the caller sends, and only a member of the venue can write.
create function public.log_activity(
  p_venue_id uuid, p_action text, p_record_table text default null, p_record_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member(p_venue_id) then
    raise exception 'Not a member of this venue' using errcode = '42501';
  end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), p_action, p_record_table, p_record_id);
end;
$$;

-- ===== 6. Creating a venue ====================================================
-- The person who creates a venue becomes its owner, in the same step, so a
-- venue never exists without somebody who can run it.
create function public.create_venue(
  p_name text, p_kind text default 'hotel', p_timezone text default 'Africa/Lagos'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id   uuid;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  -- One person setting up venues by the hundred is a script, not a hotel.
  if (select count(*) from public.venues where created_by = v_user) >= 20 then
    raise exception 'Too many venues for one person' using errcode = '54000';
  end if;
  insert into public.venues (name, kind, timezone, created_by)
  values (btrim(p_name), p_kind, p_timezone, v_user)
  returning id into v_id;
  insert into public.venue_members (venue_id, user_id, role) values (v_id, v_user, 'owner');
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_id, v_user, 'venue_created', 'venues', v_id::text);
  return v_id;
end;
$$;

-- ===== 7. Rights: closed first, then only what is needed =====================
revoke all on public.venues, public.venue_members, public.activity_log from public, anon, authenticated;
revoke all on function public.venues_check_timezone() from public, anon, authenticated;
revoke all on function public.is_member(uuid) from public, anon;
revoke all on function public.has_role(uuid, text[]) from public, anon;
revoke all on function public.log_activity(uuid, text, text, text) from public, anon;
revoke all on function public.create_venue(text, text, text) from public, anon;

grant select on public.venues, public.venue_members to authenticated;
grant update (name, kind, timezone, logo_path, wifi_name, wifi_password,
              breakfast_from, breakfast_to, checkout_time)
  on public.venues to authenticated;
grant select on public.activity_log to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, text[]) to authenticated;
grant execute on function public.log_activity(uuid, text, text, text) to authenticated;
grant execute on function public.create_venue(text, text, text) to authenticated;

-- The Worker's server key. It skips RLS, and is only used after the Worker
-- has checked who is calling (docs/product/BUILD.md section 4).
grant select, insert, update on public.venues, public.venue_members to service_role;
grant select, insert on public.activity_log to service_role;
grant execute on function public.is_member(uuid), public.has_role(uuid, text[]),
  public.log_activity(uuid, text, text, text), public.create_venue(text, text, text)
  to service_role;

-- ===== 8. RLS =================================================================
alter table public.venues enable row level security;
alter table public.venue_members enable row level security;
alter table public.activity_log enable row level security;

create policy venues_read on public.venues
  for select to authenticated using ((select public.is_member(id)));

create policy venues_update on public.venues
  for update to authenticated
  using ((select public.has_role(id, array['owner', 'manager'])))
  with check ((select public.has_role(id, array['owner', 'manager'])));

create policy venue_members_read on public.venue_members
  for select to authenticated using ((select public.is_member(venue_id)));

-- Owners and managers see the log; front desk does not need it.
create policy activity_log_read on public.activity_log
  for select to authenticated
  using ((select public.has_role(venue_id, array['owner', 'manager'])));
