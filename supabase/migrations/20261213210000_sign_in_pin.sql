-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261213210000_sign_in_pin.sql: the PIN that unlocks the app on a device,
-- and the app's actions moved behind thin public doors.
--
-- What this is:
--   private.user_pins   each person's PIN, as a bcrypt hash, and how many
--                       wrong tries in a row
--   set_my_pin          choose a PIN (4 digits). Replacing an existing PIN
--                       needs an email code from the last 15 minutes.
--   check_my_pin        'ok', 'wrong', 'locked' (5 wrong tries) or 'no_pin'
--   my_pin_state        'none', 'set' or 'locked'
--
-- Why: sign in is an email code, then a PIN on the device (Rhema's design,
-- in use since 2026-10-29). The PIN is checked here, not in the browser, so
-- the 5 tries limit cannot be got round by clearing the browser.
--
-- The doors: every action the app calls is a small "security invoker"
-- function in public (runs with the caller's own rights) that calls the real
-- one in private. The private schema is not served by the web API, so the
-- security advisor's two accepted warnings on create_venue and
-- log_activity go away too.
--
-- Never: let anybody read user_pins, or return a hash from any function.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ===== 1. The PINs ============================================================
create table private.user_pins (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  pin_hash         text not null,
  failed_attempts  integer not null default 0 check (failed_attempts >= 0),
  updated_at       timestamptz not null default now()
);
revoke all on private.user_pins from public, anon, authenticated;
alter table private.user_pins enable row level security;

-- ===== 2. When this session's email code was used =============================
-- Supabase writes how and when the person signed in into the token ("amr").
create function private.signed_in_at()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select to_timestamp(max((entry ->> 'timestamp')::double precision))
  from jsonb_array_elements(
    coalesce(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'amr',
      '[]'::jsonb
    )
  ) as entry
  where jsonb_typeof(entry) = 'object' and (entry ->> 'timestamp') ~ '^[0-9]+(\.[0-9]+)?$';
$$;

-- ===== 3. Choose a PIN ========================================================
create function private.set_my_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_signed_in timestamptz;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'The PIN must be 4 digits' using errcode = '22023';
  end if;
  -- Lock the row, so two taps at once cannot both pass the check below.
  perform 1 from private.user_pins where user_id = v_user for update;
  if found then
    v_signed_in := private.signed_in_at();
    if v_signed_in is null or v_signed_in < now() - interval '15 minutes' then
      raise exception 'fresh_sign_in_needed' using errcode = '42501';
    end if;
  end if;
  insert into private.user_pins (user_id, pin_hash, failed_attempts, updated_at)
  values (v_user, extensions.crypt(p_pin, extensions.gen_salt('bf')), 0, now())
  on conflict (user_id) do update
    set pin_hash = excluded.pin_hash, failed_attempts = 0, updated_at = now();
end;
$$;

-- ===== 4. Check a PIN =========================================================
create function private.check_my_pin(p_pin text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_hash text;
  v_fails integer;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select pin_hash, failed_attempts into v_hash, v_fails
  from private.user_pins where user_id = v_user for update;
  if not found then
    return 'no_pin';
  end if;
  if v_fails >= 5 then
    return 'locked';
  end if;
  if p_pin is not null and extensions.crypt(p_pin, v_hash) = v_hash then
    if v_fails > 0 then
      update private.user_pins set failed_attempts = 0 where user_id = v_user;
    end if;
    return 'ok';
  end if;
  update private.user_pins set failed_attempts = v_fails + 1 where user_id = v_user;
  return case when v_fails + 1 >= 5 then 'locked' else 'wrong' end;
end;
$$;

-- ===== 5. Has this person a PIN? ==============================================
create function private.my_pin_state()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case when failed_attempts >= 5 then 'locked' else 'set' end
    from private.user_pins where user_id = (select auth.uid())
  ), 'none');
$$;

-- ===== 6. create_venue and log_activity move behind doors =====================
alter function public.create_venue(text, text, text) set schema private;
alter function public.log_activity(uuid, text, text, text) set schema private;

-- ===== 7. The public doors ====================================================
create function public.set_my_pin(p_pin text) returns void
language sql security invoker set search_path = ''
as $$ select private.set_my_pin(p_pin); $$;

create function public.check_my_pin(p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.check_my_pin(p_pin); $$;

create function public.my_pin_state() returns text
language sql stable security invoker set search_path = ''
as $$ select private.my_pin_state(); $$;

create function public.create_venue(
  p_name text, p_kind text default 'hotel', p_timezone text default 'Africa/Lagos'
) returns uuid
language sql security invoker set search_path = ''
as $$ select private.create_venue(p_name, p_kind, p_timezone); $$;

create function public.log_activity(
  p_venue_id uuid, p_action text, p_record_table text default null, p_record_id text default null
) returns void
language sql security invoker set search_path = ''
as $$ select private.log_activity(p_venue_id, p_action, p_record_table, p_record_id); $$;

-- ===== 8. Rights ==============================================================
revoke all on function private.signed_in_at() from public, anon;
revoke all on function private.set_my_pin(text) from public, anon;
revoke all on function private.check_my_pin(text) from public, anon;
revoke all on function private.my_pin_state() from public, anon;
revoke all on function public.set_my_pin(text) from public, anon;
revoke all on function public.check_my_pin(text) from public, anon;
revoke all on function public.my_pin_state() from public, anon;
revoke all on function public.create_venue(text, text, text) from public, anon;
revoke all on function public.log_activity(uuid, text, text, text) from public, anon;

grant execute on function
  private.signed_in_at(), private.set_my_pin(text), private.check_my_pin(text),
  private.my_pin_state(), public.set_my_pin(text), public.check_my_pin(text),
  public.my_pin_state(), public.create_venue(text, text, text),
  public.log_activity(uuid, text, text, text)
  to authenticated, service_role;
