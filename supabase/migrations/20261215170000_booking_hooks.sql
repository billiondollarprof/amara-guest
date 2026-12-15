-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215170000_booking_hooks.sql: each hotel's own key for its booking
-- system (BUILD B.3, part 1 of 2; the messages are in 20261215170100).
--
--   public.venue_hook_keys   one working key per hotel; only its fingerprint
--                            (SHA-256) is kept, never the key
--   public.hook_events       every message the booking system sent: what,
--                            its reference, what came of it (never a name)
--   hook_key_new             make a key (the old one stops), shown once
--   hook_key_stop            stop the key
--   private.is_member,       also true inside one booking system message,
--   private.works_desk       for that message's hotel only
--
-- Why: Anthony, 2026-12-15: "Each hotel gets its own webhook address, so
-- whatever booking system it uses can connect." Amara's checkin-webhook
-- (LIVE since 2026-08-11), studied: one key per business, kept as a
-- SHA-256 fingerprint; the booking system's own reference makes a repeat
-- safe; check in and check out on the same address. Done better here: the
-- booking itself, its change and its cancel come in too, and every message
-- is listed for the hotel to see.
--
-- The key acts as the hotel's front desk, through the same doors the desk
-- uses (book, booking_change, booking_cancel, booking_check_in, check_out),
-- so every rule they keep holds for the booking system too.
--
-- Never: keep or return the key after it is made; let a key act for any
-- hotel but its own; let anybody but the Worker send a message; put a
-- guest's name or phone in hook_events.
-- =============================================================================

-- ===== 1. The keys ============================================================
create table public.venue_hook_keys (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references public.venues (id) on delete cascade,
  key_hash      text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  -- The last 4 letters, so the screen can say which key it is.
  key_hint      text not null check (key_hint ~ '^[0-9a-f]{4}$'),
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  stopped_at    timestamptz,
  stopped_by    uuid references auth.users (id) on delete set null
);
-- One working key per hotel.
create unique index venue_hook_keys_one_idx on public.venue_hook_keys (venue_id)
  where stopped_at is null;

revoke all on public.venue_hook_keys from public, anon, authenticated;
alter table public.venue_hook_keys enable row level security;
-- Everything but the fingerprint, for those with admin access.
grant select (id, venue_id, key_hint, created_at, last_used_at, stopped_at)
  on public.venue_hook_keys to authenticated;
create policy venue_hook_keys_read on public.venue_hook_keys
  for select to authenticated
  using ((select private.is_admin(venue_id)));

-- ===== 2. The messages ========================================================
create table public.hook_events (
  id            bigint generated always as identity primary key,
  venue_id      uuid not null references public.venues (id) on delete cascade,
  event         text not null check (event ~ '^[a-z_]{1,20}$'),
  external_ref  text check (external_ref is null or char_length(external_ref) <= 120),
  result        text not null check (result ~ '^[a-z_]{1,30}$'),
  at            timestamptz not null default now()
);
create index hook_events_venue_at_idx on public.hook_events (venue_id, at desc);

revoke all on public.hook_events from public, anon, authenticated;
alter table public.hook_events enable row level security;
grant select on public.hook_events to authenticated;
create policy hook_events_read on public.hook_events
  for select to authenticated
  using ((select private.is_admin(venue_id)));

-- ===== 3. Make a key, stop a key ==============================================
-- The key: "agh_" and 64 letters from two random ids (244 random bits).
-- Returned once. Kept only as its SHA-256, which Postgres has built in.
create function private.hook_key_new(p_venue_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_key  text;
  v_id   uuid;
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only someone with admin access can do this' using errcode = '42501';
  end if;
  if (select kind from public.venues where id = p_venue_id) <> 'hotel' then
    raise exception 'hotels_only' using errcode = '22023';
  end if;
  -- One at a time per hotel, and not more than 10 keys an hour.
  perform 1 from public.venues where id = p_venue_id for update;
  if (select count(*) from public.venue_hook_keys
      where venue_id = p_venue_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_keys' using errcode = '23514';
  end if;
  update public.venue_hook_keys set stopped_at = now(), stopped_by = v_user
  where venue_id = p_venue_id and stopped_at is null;
  v_key := 'agh_' || replace(gen_random_uuid()::text, '-', '')
                  || replace(gen_random_uuid()::text, '-', '');
  insert into public.venue_hook_keys (venue_id, key_hash, key_hint, created_by)
  values (p_venue_id, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), right(v_key, 4), v_user)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'hook_key_made', 'venue_hook_keys', v_id::text);
  return v_key;
end;
$$;

create function private.hook_key_stop(p_venue_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id   uuid;
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only someone with admin access can do this' using errcode = '42501';
  end if;
  update public.venue_hook_keys set stopped_at = now(), stopped_by = v_user
  where venue_id = p_venue_id and stopped_at is null
  returning id into v_id;
  if v_id is null then
    raise exception 'no_key' using errcode = '22023';
  end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'hook_key_stopped', 'venue_hook_keys', v_id::text);
end;
$$;

create function public.hook_key_new(p_venue_id uuid) returns text
language sql security invoker set search_path = ''
as $$ select private.hook_key_new(p_venue_id); $$;
create function public.hook_key_stop(p_venue_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.hook_key_stop(p_venue_id); $$;

revoke all on function private.hook_key_new(uuid), private.hook_key_stop(uuid),
  public.hook_key_new(uuid), public.hook_key_stop(uuid)
  from public, anon, authenticated;
grant execute on function private.hook_key_new(uuid), private.hook_key_stop(uuid),
  public.hook_key_new(uuid), public.hook_key_stop(uuid)
  to authenticated, service_role;

-- ===== 4. Inside one message, the key acts as its hotel's front desk ==========
-- private.hook_event (20261215170100) sets amara.hook_venue for the length
-- of one message, after it has found the key, and clears it after. Only
-- the Worker may run hook_event. Nothing a signed in person can call sets
-- it, and it names one hotel, so it opens nothing anywhere else.
create or replace function private.is_member(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(current_setting('amara.hook_venue', true), '') = p_venue_id::text
    or exists (
      select 1 from public.venue_members m
      where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
        and m.removed_at is null
    );
$$;

create or replace function private.works_desk(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(current_setting('amara.hook_venue', true), '') = p_venue_id::text
    or exists (
      select 1 from public.venue_members m
      where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
        and m.removed_at is null
        and (m.role in ('owner', 'manager', 'admin') or m.admin_access or m.can_desk)
    );
$$;
