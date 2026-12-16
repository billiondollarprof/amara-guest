-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216030000_concierge.sql: the Concierge on a hotel room's TV, and the
-- Requests it sends to staff (BUILD 4.2).
--
--   venues.concierge_off      what the hotel has switched off, from the
--                             fixed list in shared/concierge.ts
--   concierge_requests        what a guest asked for from the TV, and when
--                             staff marked it done
--   tv_concierge(token)       (Worker only) what the TV's Concierge offers,
--                             and this stay's own requests
--   tv_ask(token, kind, choice)
--                             (Worker only) a guest asks from the TV
--   concierge_done(request)   staff mark a request done, once, logged
--
-- Why: PLAN.md section 7. "A request from the TV lands on the dashboard for
-- staff, with a sound." The guest works the Concierge with the remote, so
-- there is nothing to type: each request is a kind from a fixed list, with
-- at most one choice picked from a fixed list (a time, how soon).
--
-- Who: every member of the venue reads its requests and marks them done
-- (housekeeping brings the towels, the kitchen the room service). A request
-- names the room, never the guest.
--
-- Never: take a request from an unpaired TV, a restaurant's screen or an
-- empty room; take free text from a TV; show one stay's requests to the
-- next guest in the room; let staff write to a request directly; reach
-- another venue's requests.
-- =============================================================================

-- ===== 1. The list, and what each kind may carry ==============================
-- The same list as shared/src/concierge.ts (CONCIERGE_KINDS). A kind with a
-- choice takes exactly one from its own short list; the rest take none.
create function private.concierge_kinds()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['towels', 'pillows', 'toiletries', 'cleaning', 'laundry', 'room_service',
               'wake_up', 'late_checkout', 'taxi', 'airport', 'call_me']::text[]
$$;

create function private.concierge_choice_ok(p_kind text, p_choice text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    -- Half hours from 4:00 am to 11:30 am.
    when 'wake_up' then coalesce(p_choice ~ '^(0[4-9]|1[01]):[03]0$', false)
    when 'late_checkout' then coalesce(p_choice in ('13:00', '14:00', '15:00', '16:00'), false)
    when 'taxi' then coalesce(p_choice in ('now', '30', '60'), false)
    else p_choice is null
  end
$$;

-- ===== 2. What the hotel switches off =========================================
alter table public.venues
  add column concierge_off text[] not null default '{}'
    check (concierge_off <@ private.concierge_kinds());

grant update (concierge_off) on public.venues to authenticated;

-- ===== 3. The requests ========================================================
create table public.concierge_requests (
  id        uuid primary key default gen_random_uuid(),
  venue_id  uuid not null references public.venues (id) on delete cascade,
  room_id   uuid not null references public.rooms (id) on delete cascade,
  stay_id   uuid not null references public.stays (id) on delete cascade,
  kind      text not null check (kind = any (private.concierge_kinds())),
  choice    text check (private.concierge_choice_ok(kind, choice)),
  asked_at  timestamptz not null default now(),
  done_at   timestamptz,
  done_by   uuid references auth.users (id) on delete set null
);
create index concierge_requests_venue_idx on public.concierge_requests (venue_id, asked_at desc);
create index concierge_requests_stay_idx on public.concierge_requests (stay_id, asked_at desc);

revoke all on public.concierge_requests from public, anon, authenticated;
alter table public.concierge_requests enable row level security;
grant select on public.concierge_requests to authenticated;

create policy concierge_requests_read on public.concierge_requests
  for select to authenticated
  using ((select private.is_member(venue_id)));

-- ===== 4. What a TV's Concierge offers ========================================
-- Null for an unknown or unpaired TV. "guest" says whether anyone is staying
-- in the room (an empty room asks for nothing). "asks" are this stay's own,
-- newest first, so the next guest never sees them.
create function private.tv_concierge(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', ve.kind,
    'off', to_jsonb(ve.concierge_off),
    'guest', s.id is not null,
    'asks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', q.kind, 'choice', q.choice,
               'askedAt', q.asked_at, 'doneAt', q.done_at)
             order by q.asked_at desc)
      from (select * from public.concierge_requests q
            where q.stay_id = s.id order by q.asked_at desc limit 20) q
    ), '[]'::jsonb)
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
$$;

-- ===== 5. A guest asks from the TV ============================================
-- Answers one word: ok, asked (the same thing is already waiting), busy
-- (20 in the last hour from this stay), off, no_guest, bad, unknown.
create function private.tv_ask(p_token_hash text, p_kind text, p_choice text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room  public.rooms;
  v_venue public.venues;
  v_stay  uuid;
begin
  select r.* into v_room
  from private.tv_devices t join public.rooms r on r.id = t.room_id
  where t.token_hash = p_token_hash and t.room_id is not null;
  if v_room.id is null then
    return 'unknown';
  end if;
  select * into v_venue from public.venues where id = v_room.venue_id;
  if v_venue.kind <> 'hotel' or p_kind = any (v_venue.concierge_off) then
    return 'off';
  end if;
  if p_kind is null or not (p_kind = any (private.concierge_kinds()))
     or not private.concierge_choice_ok(p_kind, p_choice) then
    return 'bad';
  end if;
  -- The open stay, locked, so two presses at once cannot both pass.
  select s.id into v_stay from public.stays s
  where s.room_id = v_room.id and s.venue_id = v_room.venue_id and s.checked_out_at is null
  for update;
  if v_stay is null then
    return 'no_guest';
  end if;
  -- The same thing already waiting: one is enough.
  if exists (select 1 from public.concierge_requests q
             where q.stay_id = v_stay and q.kind = p_kind and q.done_at is null) then
    return 'asked';
  end if;
  if (select count(*) from public.concierge_requests q
      where q.stay_id = v_stay and q.asked_at > now() - interval '1 hour') >= 20 then
    return 'busy';
  end if;
  insert into public.concierge_requests (venue_id, room_id, stay_id, kind, choice)
  values (v_room.venue_id, v_room.id, v_stay, p_kind, p_choice);
  insert into public.activity_log (venue_id, action, record_table, record_id)
  values (v_room.venue_id, 'concierge_asked', 'rooms', v_room.id::text);
  return 'ok';
end;
$$;

-- ===== 6. Staff mark a request done ===========================================
create function private.concierge_done(p_request_id uuid)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_at    timestamptz;
begin
  select q.venue_id, q.done_at into v_venue, v_at
  from public.concierge_requests q where q.id = p_request_id
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'You cannot mark this request' using errcode = '42501';
  end if;
  -- Done already: the first time stands, so a double tap does nothing.
  if v_at is not null then
    return v_at;
  end if;
  update public.concierge_requests
  set done_at = now(), done_by = (select auth.uid())
  where id = p_request_id
  returning done_at into v_at;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'concierge_done', 'concierge_requests', p_request_id::text);
  return v_at;
end;
$$;

-- ===== 7. The doors ===========================================================
create function public.tv_concierge(p_token_hash text) returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.tv_concierge(p_token_hash); $$;
create function public.tv_ask(p_token_hash text, p_kind text, p_choice text) returns text
language sql volatile security invoker set search_path = ''
as $$ select private.tv_ask(p_token_hash, p_kind, p_choice); $$;
create function public.concierge_done(p_request_id uuid) returns timestamptz
language sql volatile security invoker set search_path = ''
as $$ select private.concierge_done(p_request_id); $$;

revoke all on function private.concierge_kinds(), private.concierge_choice_ok(text, text)
  from public, anon;
grant execute on function private.concierge_kinds(), private.concierge_choice_ok(text, text)
  to authenticated, service_role;

revoke all on function private.tv_concierge(text), public.tv_concierge(text),
  private.tv_ask(text, text, text), public.tv_ask(text, text, text)
  from public, anon, authenticated;
grant execute on function private.tv_concierge(text), public.tv_concierge(text),
  private.tv_ask(text, text, text), public.tv_ask(text, text, text)
  to service_role;

revoke all on function private.concierge_done(uuid), public.concierge_done(uuid)
  from public, anon;
grant execute on function private.concierge_done(uuid), public.concierge_done(uuid)
  to authenticated;
