-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214030000_tv_pairing.sql: a TV belongs to one room, joined once with
-- a 6 letter code.
--
-- What this is:
--   private.tv_devices    every TV that has asked for a code: a hash of its
--                         own secret, its code while it waits, and the room
--                         it belongs to once paired
--   private.tv_pair_tries wrong codes per person, so codes cannot be guessed
--   tv_start      (Worker only) a TV asks for a code, valid 15 minutes
--   tv_whoami     (Worker only) a TV asks "which room am I?"
--   pair_tv       owner or manager types the code on a room: 'ok',
--                 'wrong_code' or 'too_many_tries' (10 wrong in 15 minutes)
--   unpair_tv     owner or manager frees the room's TV
--   room_tvs      which rooms of a venue have a TV, and when it last called
--
-- Why: a TV has nobody signed in at it, so it proves who it is with a long
-- secret only it holds. We keep a hash of that secret, never the secret.
-- The code is how staff tell us which room the TV is in (PLAN.md section 5).
-- One TV per room: pairing a new one frees the old one.
--
-- Never: return a token hash to anybody, let a TV choose its own room, or
-- let staff of one venue pair a TV into another venue's room.
-- =============================================================================

-- ===== 1. The TVs =============================================================
create table private.tv_devices (
  id               uuid primary key default gen_random_uuid(),
  token_hash       text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  pair_code        text check (pair_code ~ '^[A-HJ-NP-Z]{6}$'),
  code_expires_at  timestamptz,
  venue_id         uuid references public.venues (id) on delete cascade,
  room_id          uuid references public.rooms (id),
  paired_at        timestamptz,
  paired_by        uuid references auth.users (id) on delete set null,
  last_seen_at     timestamptz,
  created_at       timestamptz not null default now(),
  -- Paired means a venue, a room and a time, all three, or none of them.
  check ((venue_id is null) = (room_id is null) and (room_id is null) = (paired_at is null)),
  -- A paired TV has no code waiting.
  check (room_id is null or pair_code is null)
);
create unique index tv_devices_code on private.tv_devices (pair_code) where pair_code is not null;
create unique index tv_devices_one_per_room on private.tv_devices (room_id) where room_id is not null;
revoke all on private.tv_devices from public, anon, authenticated;
alter table private.tv_devices enable row level security;

create table private.tv_pair_tries (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  failures      integer not null default 0 check (failures >= 0),
  window_start  timestamptz not null default now()
);
revoke all on private.tv_pair_tries from public, anon, authenticated;
alter table private.tv_pair_tries enable row level security;

-- ===== 2. A new code: 6 letters, no I or O (they look like 1 and 0) ==========
create function private.new_pair_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  raw bytea := extensions.gen_random_bytes(32);
  code text := '';
  b integer;
  i integer := 0;
begin
  -- 24 letters: bytes 240 and above are skipped so every letter is as likely.
  while char_length(code) < 6 loop
    if i >= 32 then
      raw := extensions.gen_random_bytes(32);
      i := 0;
    end if;
    b := get_byte(raw, i);
    i := i + 1;
    if b < 240 then
      code := code || substr(letters, (b % 24) + 1, 1);
    end if;
  end loop;
  return code;
end;
$$;

-- ===== 3. A TV asks for a code (the Worker calls this) ========================
create function private.tv_start(p_token_hash text)
returns table (code text, expires_at timestamptz, paired boolean)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v private.tv_devices;
  v_code text;
  tries integer := 0;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'bad_token' using errcode = '22023';
  end if;
  select * into v from private.tv_devices where token_hash = p_token_hash for update;
  if v.room_id is not null then
    return query select null::text, null::timestamptz, true;
    return;
  end if;
  -- A still valid code is kept, so a TV that reloads shows the same code.
  if v.pair_code is not null and v.code_expires_at > now() + interval '1 minute' then
    return query select v.pair_code, v.code_expires_at, false;
    return;
  end if;
  loop
    tries := tries + 1;
    v_code := private.new_pair_code();
    -- A code still held by another waiting TV is skipped; an expired one is
    -- taken over.
    if not exists (select 1 from private.tv_devices d
                   where d.pair_code = v_code and d.code_expires_at > now()) then
      update private.tv_devices set pair_code = null, code_expires_at = null
      where pair_code = v_code;
      exit;
    end if;
    if tries >= 20 then
      raise exception 'no_code_free' using errcode = '54000';
    end if;
  end loop;
  if v.id is null then
    insert into private.tv_devices (token_hash, pair_code, code_expires_at)
    values (p_token_hash, v_code, now() + interval '15 minutes')
    returning * into v;
  else
    update private.tv_devices
    set pair_code = v_code, code_expires_at = now() + interval '15 minutes'
    where id = v.id
    returning * into v;
  end if;
  return query select v.pair_code, v.code_expires_at, false;
end;
$$;

-- ===== 4. A TV asks which room it is (the Worker calls this) =================
create function private.tv_whoami(p_token_hash text)
returns table (
  paired boolean, venue_id uuid, venue_name text, room_id uuid, room_number text,
  room_name text, code text, code_expires_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v private.tv_devices;
begin
  select * into v from private.tv_devices where token_hash = p_token_hash;
  if v.id is null then
    return;
  end if;
  -- At most one write a minute per TV, so a TV that asks often costs little.
  if v.last_seen_at is null or v.last_seen_at < now() - interval '1 minute' then
    update private.tv_devices set last_seen_at = now() where id = v.id;
  end if;
  if v.room_id is null then
    return query select false, null::uuid, null::text, null::uuid, null::text, null::text,
      case when v.code_expires_at > now() then v.pair_code end,
      case when v.code_expires_at > now() then v.code_expires_at end;
    return;
  end if;
  return query
    select true, ve.id, ve.name, r.id, r.number, r.name, null::text, null::timestamptz
    from public.rooms r join public.venues ve on ve.id = r.venue_id
    where r.id = v.room_id;
end;
$$;

-- ===== 5. Staff pair a TV with a room =========================================
create function private.pair_tv(p_venue_id uuid, p_room_id uuid, p_code text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z]', '', 'g'));
  v_tries private.tv_pair_tries;
  v_device uuid;
begin
  if v_user is null or not private.has_role(p_venue_id, array['owner', 'manager']) then
    raise exception 'Only the owner or a manager can pair a TV' using errcode = '42501';
  end if;
  perform 1 from public.rooms
  where id = p_room_id and venue_id = p_venue_id and archived_at is null
  for update;
  if not found then
    raise exception 'That room is not available' using errcode = '22023';
  end if;

  -- Wrong codes are counted per person: 10 in 15 minutes, then a wait.
  insert into private.tv_pair_tries (user_id) values (v_user) on conflict (user_id) do nothing;
  select * into v_tries from private.tv_pair_tries where user_id = v_user for update;
  if v_tries.window_start < now() - interval '15 minutes' then
    update private.tv_pair_tries set failures = 0, window_start = now() where user_id = v_user;
    v_tries.failures := 0;
  end if;
  if v_tries.failures >= 10 then
    return 'too_many_tries';
  end if;

  select id into v_device from private.tv_devices
  where pair_code = v_code and code_expires_at > now() and room_id is null
  for update;
  if v_device is null then
    update private.tv_pair_tries set failures = failures + 1 where user_id = v_user;
    return 'wrong_code';
  end if;

  -- One TV per room: the TV already there is freed and asks for a new code.
  update private.tv_devices
  set venue_id = null, room_id = null, paired_at = null, paired_by = null
  where room_id = p_room_id;
  update private.tv_devices
  set venue_id = p_venue_id, room_id = p_room_id, paired_at = now(), paired_by = v_user,
      pair_code = null, code_expires_at = null
  where id = v_device;
  update private.tv_pair_tries set failures = 0, window_start = now() where user_id = v_user;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'tv_paired', 'rooms', p_room_id::text);
  return 'ok';
end;
$$;

-- ===== 6. Staff free a room's TV ==============================================
create function private.unpair_tv(p_room_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.rooms where id = p_room_id;
  if v_venue is null or not private.has_role(v_venue, array['owner', 'manager']) then
    raise exception 'Only the owner or a manager can unpair a TV' using errcode = '42501';
  end if;
  update private.tv_devices
  set venue_id = null, room_id = null, paired_at = null, paired_by = null
  where room_id = p_room_id;
  if found then
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (v_venue, auth.uid(), 'tv_unpaired', 'rooms', p_room_id::text);
  end if;
end;
$$;

-- ===== 7. Which rooms have a TV ===============================================
create function private.room_tvs(p_venue_id uuid)
returns table (room_id uuid, paired_at timestamptz, last_seen_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.room_id, d.paired_at, d.last_seen_at
  from private.tv_devices d
  where d.venue_id = p_venue_id and private.is_member(p_venue_id);
$$;

-- ===== 8. The public doors ====================================================
create function public.tv_start(p_token_hash text)
returns table (code text, expires_at timestamptz, paired boolean)
language sql volatile security invoker set search_path = ''
as $$ select * from private.tv_start(p_token_hash) $$;

create function public.tv_whoami(p_token_hash text)
returns table (
  paired boolean, venue_id uuid, venue_name text, room_id uuid, room_number text,
  room_name text, code text, code_expires_at timestamptz
)
language sql volatile security invoker set search_path = ''
as $$ select * from private.tv_whoami(p_token_hash) $$;

create function public.pair_tv(p_venue_id uuid, p_room_id uuid, p_code text) returns text
language sql volatile security invoker set search_path = ''
as $$ select private.pair_tv(p_venue_id, p_room_id, p_code) $$;

create function public.unpair_tv(p_room_id uuid) returns void
language sql volatile security invoker set search_path = ''
as $$ select private.unpair_tv(p_room_id) $$;

create function public.room_tvs(p_venue_id uuid)
returns table (room_id uuid, paired_at timestamptz, last_seen_at timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from private.room_tvs(p_venue_id) $$;

-- ===== 9. Who may run what ====================================================
-- The TV's two functions are for the Worker (service_role) only.
revoke all on function private.new_pair_code() from public, anon, authenticated;
revoke all on function private.tv_start(text) from public, anon, authenticated;
revoke all on function private.tv_whoami(text) from public, anon, authenticated;
revoke all on function public.tv_start(text) from public, anon, authenticated;
revoke all on function public.tv_whoami(text) from public, anon, authenticated;
grant execute on function private.tv_start(text), private.tv_whoami(text),
  public.tv_start(text), public.tv_whoami(text) to service_role;

revoke all on function private.pair_tv(uuid, uuid, text) from public, anon;
revoke all on function private.unpair_tv(uuid) from public, anon;
revoke all on function private.room_tvs(uuid) from public, anon;
revoke all on function public.pair_tv(uuid, uuid, text) from public, anon;
revoke all on function public.unpair_tv(uuid) from public, anon;
revoke all on function public.room_tvs(uuid) from public, anon;
grant execute on function
  private.pair_tv(uuid, uuid, text), private.unpair_tv(uuid), private.room_tvs(uuid),
  public.pair_tv(uuid, uuid, text), public.unpair_tv(uuid), public.room_tvs(uuid)
  to authenticated;

-- ===== 10. An archived room lets its TV go ====================================
-- The archive window promises "its TV stops showing anything". The freed TV
-- shows a new code, so it can be paired with another room.
create function private.rooms_free_tv()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.archived_at is not null and old.archived_at is null then
    update private.tv_devices
    set venue_id = null, room_id = null, paired_at = null, paired_by = null
    where room_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.rooms_free_tv() from public, anon, authenticated;
create trigger rooms_free_tv after update of archived_at on public.rooms
for each row execute function private.rooms_free_tv();
