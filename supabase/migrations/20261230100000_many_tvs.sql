-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261230100000_many_tvs.sql: more than one TV in a room, each with a name.
--
--   tv_devices.name            which TV of the room it is: Bedroom, Sitting room
--   tv_devices.welcomed_stay_id   the stay this TV has welcomed
--   tv_pair_room               pair, as one more TV or in another one's place
--   tv_rename, tv_unpair       one TV, by its own id
--   room_tvs                   every TV, with its id and name
--   tv_now, tv_welcome_seen    each TV of the room welcomes the guest once
--
-- Why: Anthony, 2026-12-30: "Can a room have 2 TVs?" Samsung, SONIFI and
-- Philips all let one room hold more than one, each showing the same guest
-- (docs/product/PAIRING-SALES-SETUP.md).
--
-- The welcome was marked once per stay, so with two TVs the first to show it
-- would have silenced the other. Now each TV remembers for itself.
--
-- pair_tv and unpair_tv stay for pages still open from before: with one TV in
-- the room they do what they always did, and with more they never guess.
--
-- Never: let anybody without the tick pair or name a TV, or without admin
-- access take one off; act on a TV of another venue; more than 6 to a room.
-- =============================================================================

-- ===== 1. The columns, and the one TV rule goes ===============================
drop index private.tv_devices_one_per_room;
create index tv_devices_room_idx on private.tv_devices (room_id) where room_id is not null;
alter table private.tv_devices
  add column name text check (name is null or (char_length(name) between 1 and 30 and name = btrim(name))),
  add column welcomed_stay_id uuid references public.stays (id) on delete set null;
create index tv_devices_welcomed_idx on private.tv_devices (welcomed_stay_id)
  where welcomed_stay_id is not null;

-- A guest welcomed before today is not welcomed again.
update private.tv_devices t set welcomed_stay_id = s.id
from public.stays s
where s.room_id = t.room_id and s.checked_out_at is null and s.welcome_shown_at is not null;

create function private.tidy_tv_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$ select nullif(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '') $$;

-- A freed TV belongs to nobody and has no name.
create function private.free_tv(p_tv_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update private.tv_devices
  set venue_id = null, room_id = null, paired_at = null, paired_by = null, name = null
  where id = p_tv_id;
$$;
create or replace function private.rooms_free_tv()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.archived_at is not null and old.archived_at is null then
    perform private.free_tv(t.id) from private.tv_devices t where t.room_id = new.id;
  end if;
  return new;
end;
$$;

-- ===== 2. Pair ================================================================
-- p_replace: the TV whose place this one takes; null adds one more. Answers
-- ok, wrong_code, too_many_tries, tv_gone (the one to replace is not there
-- any more) or room_full.
create function private.tv_pair_room(p_venue_id uuid, p_room_id uuid, p_code text,
                                     p_name text default null, p_replace uuid default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z]', '', 'g'));
  v_name text := private.tidy_tv_name(p_name);
  v_tries private.tv_pair_tries;
  v_device uuid;
begin
  if v_user is null or not private.may_pair(p_venue_id) then
    raise exception 'This person may not pair a TV' using errcode = '42501';
  end if;
  if char_length(v_name) > 30 then
    raise exception 'tv_name' using errcode = '23514';
  end if;
  -- One at a time per room, so two people cannot pass the limit together.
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

  if p_replace is not null then
    if not exists (select 1 from private.tv_devices where id = p_replace and room_id = p_room_id) then
      return 'tv_gone';
    end if;
  elsif (select count(*) from private.tv_devices where room_id = p_room_id) >= 6 then
    return 'room_full';
  end if;

  select id into v_device from private.tv_devices
  where pair_code = v_code and code_expires_at > now() and room_id is null
  for update;
  if v_device is null then
    update private.tv_pair_tries set failures = failures + 1 where user_id = v_user;
    return 'wrong_code';
  end if;

  if p_replace is not null then
    -- The new TV stands where the old one stood, so it keeps the name.
    v_name := coalesce(v_name, (select name from private.tv_devices where id = p_replace));
    perform private.free_tv(p_replace);
  end if;
  update private.tv_devices
  set venue_id = p_venue_id, room_id = p_room_id, paired_at = now(), paired_by = v_user,
      pair_code = null, code_expires_at = null, name = v_name
  where id = v_device;
  update private.tv_pair_tries set failures = 0, window_start = now() where user_id = v_user;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, case when p_replace is null then 'tv_paired' else 'tv_replaced' end,
          'rooms', p_room_id::text);
  return 'ok';
end;
$$;

-- ===== 3. Name one, and take one off ==========================================
create function private.tv_rename(p_tv_id uuid, p_name text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v private.tv_devices;
begin
  select * into v from private.tv_devices where id = p_tv_id and room_id is not null for update;
  -- The same answer for a TV that is not there and one of another venue.
  if v.id is null or not private.may_pair(v.venue_id) then
    raise exception 'This person may not name that TV' using errcode = '42501';
  end if;
  if char_length(private.tidy_tv_name(p_name)) > 30 then
    raise exception 'tv_name' using errcode = '23514';
  end if;
  update private.tv_devices set name = private.tidy_tv_name(p_name) where id = v.id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v.venue_id, auth.uid(), 'tv_named', 'rooms', v.room_id::text);
end;
$$;

create function private.tv_unpair(p_tv_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v private.tv_devices;
begin
  select * into v from private.tv_devices where id = p_tv_id and room_id is not null for update;
  if v.id is null or not private.is_admin(v.venue_id) then
    raise exception 'Only admin access can unpair a TV' using errcode = '42501';
  end if;
  perform private.free_tv(v.id);
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v.venue_id, auth.uid(), 'tv_unpaired', 'rooms', v.room_id::text);
end;
$$;

-- ===== 4. The two calls from before ===========================================
-- With one TV in the room, the new one takes its place, as those pages say.
-- With more, it is added, so nothing is taken off that nobody named.
create or replace function private.pair_tv(p_venue_id uuid, p_room_id uuid, p_code text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_there uuid[];
begin
  if not private.may_pair(p_venue_id) then
    raise exception 'This person may not pair a TV' using errcode = '42501';
  end if;
  select array_agg(id) into v_there from private.tv_devices where room_id = p_room_id;
  return private.tv_pair_room(p_venue_id, p_room_id, p_code, null,
                              case when cardinality(v_there) = 1 then v_there[1] end);
end;
$$;

create or replace function private.unpair_tv(p_room_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_there uuid[];
begin
  select venue_id into v_venue from public.rooms where id = p_room_id;
  if v_venue is null or not private.is_admin(v_venue) then
    raise exception 'Only admin access can unpair a TV' using errcode = '42501';
  end if;
  select array_agg(id) into v_there from private.tv_devices where room_id = p_room_id;
  if cardinality(v_there) > 1 then
    raise exception 'That room has more than one TV' using errcode = '22023';
  elsif cardinality(v_there) = 1 then
    perform private.tv_unpair(v_there[1]);
  end if;
end;
$$;

-- ===== 5. Every TV, for staff =================================================
drop function public.room_tvs(uuid);
drop function private.room_tvs(uuid);
create function private.room_tvs(p_venue_id uuid)
returns table (room_id uuid, paired_at timestamptz, last_seen_at timestamptz, tv_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.room_id, d.paired_at, d.last_seen_at, d.id, d.name from private.tv_devices d
  where d.venue_id = p_venue_id and d.room_id is not null and private.is_member(p_venue_id)
  order by d.paired_at, d.id
$$;

-- ===== 6. Each TV welcomes the guest once =====================================
-- Due when nobody has seen it yet, or when this TV was already in the room at
-- check in and has not shown it. A TV put in halfway through a stay does not
-- welcome a guest who was welcomed days ago.
create or replace function private.tv_now(p_token_hash text)
returns table (
  paired boolean, venue_id uuid, venue_name text, room_id uuid, room_number text,
  room_name text, code text, code_expires_at timestamptz,
  welcome_stay_id uuid, welcome_name text, welcome_visit integer
)
language sql
volatile
security definer
set search_path = ''
as $$
  select w.paired, w.venue_id, w.venue_name, w.room_id, w.room_number, w.room_name,
         w.code, w.code_expires_at, s.id, g.name, s.visit_number
  from private.tv_whoami(p_token_hash) w
  left join private.tv_devices t on t.token_hash = p_token_hash
  left join public.stays s
    on s.room_id = w.room_id
   and s.checked_out_at is null
   and s.id is distinct from t.welcomed_stay_id
   and (s.welcome_shown_at is null or t.paired_at <= s.checked_in_at)
  left join public.guests g on g.id = s.guest_id
$$;

create or replace function private.tv_welcome_seen(p_token_hash text, p_stay_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update private.tv_devices t set welcomed_stay_id = s.id
  from public.stays s
  where t.token_hash = p_token_hash and s.id = p_stay_id
    and s.room_id = t.room_id and s.checked_out_at is null
    and t.welcomed_stay_id is distinct from s.id;
  if not found then
    return false;
  end if;
  update public.stays set welcome_shown_at = now()
  where id = p_stay_id and welcome_shown_at is null;
  return true;
end;
$$;

-- ===== 7. Doors, and who may use them ==========================================
create function public.tv_pair_room(p_venue_id uuid, p_room_id uuid, p_code text,
                                    p_name text default null, p_replace uuid default null)
returns text language sql volatile security invoker set search_path = ''
as $$ select private.tv_pair_room(p_venue_id, p_room_id, p_code, p_name, p_replace) $$;
create function public.tv_rename(p_tv_id uuid, p_name text)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.tv_rename(p_tv_id, p_name) $$;
create function public.tv_unpair(p_tv_id uuid)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.tv_unpair(p_tv_id) $$;
create function public.room_tvs(p_venue_id uuid)
returns table (room_id uuid, paired_at timestamptz, last_seen_at timestamptz, tv_id uuid, name text)
language sql stable security invoker set search_path = ''
as $$ select * from private.room_tvs(p_venue_id) $$;

revoke all on function private.free_tv(uuid), private.tidy_tv_name(text)
  from public, anon, authenticated;
revoke all on function
  private.tv_pair_room(uuid, uuid, text, text, uuid), public.tv_pair_room(uuid, uuid, text, text, uuid),
  private.tv_rename(uuid, text), public.tv_rename(uuid, text),
  private.tv_unpair(uuid), public.tv_unpair(uuid),
  private.room_tvs(uuid), public.room_tvs(uuid)
  from public, anon, authenticated;
grant execute on function
  private.tv_pair_room(uuid, uuid, text, text, uuid), public.tv_pair_room(uuid, uuid, text, text, uuid),
  private.tv_rename(uuid, text), public.tv_rename(uuid, text),
  private.tv_unpair(uuid), public.tv_unpair(uuid),
  private.room_tvs(uuid), public.room_tvs(uuid)
  to authenticated;
