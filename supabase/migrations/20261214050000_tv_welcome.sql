-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214050000_tv_welcome.sql: the TV learns when to welcome a guest, and
-- says when it has.
--
--   tv_now           (Worker only) everything tv_whoami says, plus the
--                    welcome that is due in this TV's room, if one is:
--                    the stay, the guest's name and the visit number
--   tv_welcome_seen  (Worker only) the TV has shown the welcome for this
--                    stay, so it is not shown again (PLAN.md section 5.3:
--                    "It shows once per stay")
--
-- Why: a TV that was off when the guest checked in asks when it wakes, and
-- the welcome is still waiting for it. The stay remembers that it was
-- shown, so a restart or a second TV never shows it twice.
--
-- Never: give a TV a guest's phone, or a name once the welcome is done;
-- let a TV mark a stay in another room; take a room or a stay's venue from
-- the TV. tv_whoami stays as it is, so nothing already deployed changes.
-- =============================================================================

-- ===== 1. What the TV should show now =========================================
-- The guest's name goes to the TV only while their welcome is due. After
-- that the TV has no need of it.
create function private.tv_now(p_token_hash text)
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
  left join public.stays s
    on s.room_id = w.room_id
   and s.checked_out_at is null
   and s.welcome_shown_at is null
  left join public.guests g on g.id = s.guest_id
$$;

-- ===== 2. The TV has shown the welcome =======================================
-- True when this call marked it. False for an unknown TV, a stay in another
-- room, a stay already checked out, or one already marked (a second call is
-- harmless).
create function private.tv_welcome_seen(p_token_hash text, p_stay_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  select room_id into v_room from private.tv_devices where token_hash = p_token_hash;
  if v_room is null then
    return false;
  end if;
  update public.stays
     set welcome_shown_at = now()
   where id = p_stay_id
     and room_id = v_room
     and checked_out_at is null
     and welcome_shown_at is null;
  return found;
end;
$$;

-- ===== 3. Doors for the Worker, and nobody else ===============================
create function public.tv_now(p_token_hash text)
returns table (
  paired boolean, venue_id uuid, venue_name text, room_id uuid, room_number text,
  room_name text, code text, code_expires_at timestamptz,
  welcome_stay_id uuid, welcome_name text, welcome_visit integer
)
language sql volatile security invoker set search_path = ''
as $$ select * from private.tv_now(p_token_hash) $$;

create function public.tv_welcome_seen(p_token_hash text, p_stay_id uuid) returns boolean
language sql volatile security invoker set search_path = ''
as $$ select private.tv_welcome_seen(p_token_hash, p_stay_id) $$;

revoke all on function private.tv_now(text) from public, anon, authenticated;
revoke all on function public.tv_now(text) from public, anon, authenticated;
revoke all on function private.tv_welcome_seen(text, uuid) from public, anon, authenticated;
revoke all on function public.tv_welcome_seen(text, uuid) from public, anon, authenticated;
grant execute on function private.tv_now(text), public.tv_now(text),
  private.tv_welcome_seen(text, uuid), public.tv_welcome_seen(text, uuid) to service_role;
