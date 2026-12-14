-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214010000_guests_and_stays.sql: Check-Ins. Guests, their stays, the
-- visit count and the Gold List.
--
-- What this is:
--   guests   one row per guest per venue: name, phone, visits so far, and
--            when they joined the Gold List. The same phone at the same
--            venue is the same guest (PLAN.md section 4).
--   stays    one row per check in: which guest, which room, when in and
--            out, which visit this is, and where it came from.
--   check_in / check_out   the only way stays are made and closed.
--
-- Why: the TV's welcome depends on the visit number (1 welcome, 2 welcome
-- back, 3 and after the Gold List). Counting is done here, once, inside one
-- locked step, so two taps at the same moment cannot count twice.
--
-- Never: let one venue see another's guests (RLS); name a guest in the
-- activity log; delete a stay (it is history).
-- =============================================================================

-- ===== 1. Phone numbers, one shape ===========================================
-- "0803 123 4567" and "+234 803 123 4567" are the same phone. Numbers
-- starting with one 0 are taken as Nigerian (+234) for now; any other
-- country is typed with its + code. Returns null when it cannot be a phone.
create function private.clean_phone(p_typed text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(coalesce(p_typed, ''), '[\s\-().]', '', 'g');
begin
  if v = '' then return null; end if;
  if v ~ '^00' then v := '+' || substr(v, 3); end if;
  if v ~ '^0[1-9][0-9]{9}$' then v := '+234' || substr(v, 2); end if;
  if v !~ '^\+[1-9][0-9]{7,14}$' then return null; end if;
  return v;
end;
$$;

-- ===== 2. guests ==============================================================
create table public.guests (
  id              uuid primary key default gen_random_uuid(),
  venue_id        uuid not null references public.venues (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  phone           text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  visit_count     integer not null default 0 check (visit_count >= 0),
  gold_since      timestamptz,
  last_stay_at    timestamptz,
  created_at      timestamptz not null default now()
);
create unique index guests_phone_unique on public.guests (venue_id, phone) where phone is not null;
create index guests_gold_idx on public.guests (venue_id, gold_since) where gold_since is not null;

-- ===== 3. stays ===============================================================
create table public.stays (
  id               uuid primary key default gen_random_uuid(),
  venue_id         uuid not null references public.venues (id) on delete cascade,
  guest_id         uuid not null references public.guests (id) on delete cascade,
  room_id          uuid not null references public.rooms (id),
  visit_number     integer not null check (visit_number >= 1),
  source           text not null default 'front_desk' check (source in ('front_desk', 'webhook')),
  checked_in_at    timestamptz not null default now(),
  checked_out_at   timestamptz,
  welcome_shown_at timestamptz,
  created_by       uuid references auth.users (id) on delete set null,
  check (checked_out_at is null or checked_out_at >= checked_in_at)
);
-- One guest per room at a time: the TV can only greet one name.
create unique index stays_one_per_room on public.stays (room_id) where checked_out_at is null;
create index stays_venue_open_idx on public.stays (venue_id) where checked_out_at is null;
create index stays_guest_idx on public.stays (guest_id, checked_in_at desc);

-- ===== 4. Check in ============================================================
create function private.check_in(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text default null
)
returns table (stay_id uuid, visit_number integer, gold boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_name  text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone text := private.clean_phone(p_phone);
  v_guest public.guests%rowtype;
  v_stay  uuid;
begin
  if not private.is_member(p_venue_id) then
    raise exception 'Not a member of this venue' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'The guest needs a name' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_phone, '')), '') is not null and v_phone is null then
    raise exception 'That phone number does not look right' using errcode = '22023';
  end if;
  -- The room must be this venue's, and not archived. Locked, so two front
  -- desks checking into one room at once cannot both pass.
  perform 1 from public.rooms
  where id = p_room_id and venue_id = p_venue_id and archived_at is null
  for update;
  if not found then
    raise exception 'That room is not available' using errcode = '22023';
  end if;
  if exists (select 1 from public.stays where room_id = p_room_id and checked_out_at is null) then
    raise exception 'room_occupied' using errcode = '23505';
  end if;

  -- The same phone is the same guest. Lock their row while counting.
  if v_phone is not null then
    select * into v_guest from public.guests
    where venue_id = p_venue_id and phone = v_phone
    for update;
  end if;
  if v_guest.id is null then
    insert into public.guests (venue_id, name, phone)
    values (p_venue_id, v_name, v_phone)
    returning * into v_guest;
  else
    -- Double tap guard: the same guest checked in seconds ago is a repeat.
    if v_guest.last_stay_at > now() - interval '30 seconds' then
      raise exception 'just_checked_in' using errcode = '23505';
    end if;
    -- The front desk may spell the name better this time.
    update public.guests set name = v_name where id = v_guest.id;
  end if;

  update public.guests
  set visit_count = visit_count + 1,
      last_stay_at = now(),
      gold_since = case
        when gold_since is null and visit_count + 1 >= 3 then now() else gold_since end
  where id = v_guest.id
  returning * into v_guest;

  insert into public.stays (venue_id, guest_id, room_id, visit_number, created_by)
  values (p_venue_id, v_guest.id, p_room_id, v_guest.visit_count, v_user)
  returning id into v_stay;

  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'checked_in', 'stays', v_stay::text);

  return query select v_stay, v_guest.visit_count, v_guest.gold_since is not null;
end;
$$;

-- ===== 5. Check out ===========================================================
create function private.check_out(p_stay_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.stays
  where id = p_stay_id and checked_out_at is null
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  update public.stays set checked_out_at = now() where id = p_stay_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'checked_out', 'stays', p_stay_id::text);
end;
$$;

-- ===== 6. The public doors ====================================================
create function public.check_in(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text default null
) returns table (stay_id uuid, visit_number integer, gold boolean)
language sql security invoker set search_path = ''
as $$ select * from private.check_in(p_venue_id, p_room_id, p_name, p_phone); $$;

create function public.check_out(p_stay_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.check_out(p_stay_id); $$;

-- ===== 7. Rights ==============================================================
revoke all on public.guests, public.stays from public, anon, authenticated;
revoke all on function private.clean_phone(text) from public, anon;
revoke all on function private.check_in(uuid, uuid, text, text) from public, anon;
revoke all on function private.check_out(uuid) from public, anon;
revoke all on function public.check_in(uuid, uuid, text, text) from public, anon;
revoke all on function public.check_out(uuid) from public, anon;

-- Staff read guests and stays; they change them only through the doors.
grant select on public.guests, public.stays to authenticated;
grant select, insert, update on public.guests, public.stays to service_role;
grant execute on function
  private.clean_phone(text), private.check_in(uuid, uuid, text, text), private.check_out(uuid),
  public.check_in(uuid, uuid, text, text), public.check_out(uuid)
  to authenticated, service_role;

-- ===== 8. RLS =================================================================
alter table public.guests enable row level security;
alter table public.stays enable row level security;

create policy guests_read on public.guests
  for select to authenticated using ((select private.is_member(venue_id)));
create policy stays_read on public.stays
  for select to authenticated using ((select private.is_member(venue_id)));
