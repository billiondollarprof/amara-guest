-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261231140000_save_once.sql: a save that waited on a device for the network.
--
--   saved_once           the key of each save that came in this way
--   save_once            does one save, once, however many times it is sent
--   private.saved_at()   when it was really made: now, or before it waited
--   activity_log.saved_at  the same, on the log line, when it waited;
--                        activity_list hands it to Admin
--
-- Why: Anthony, 2026-12-31: what works offline in the pharmacy should work
-- here, "saving in the local machine ... whenever network comes, it uploads
-- automatically on its own ... So no data is lost." A weak network can take a
-- save and lose the answer, so the device must be able to send it again.
--
-- How: the device makes a key for each save and sends how long it waited, not
-- the time, because a phone's clock can be wrong. Each save is done by the
-- same function the app uses with a good network, as the same person, so every
-- check it makes still holds on the day it comes in.
--
-- Never: do anything the person could not do themselves; do a key twice; take
-- a save that waited over 7 days; let the app say when a thing happened in any
-- other way.
-- Undo: supabase/rollbacks/20261231140000_save_once.down.sql
-- =============================================================================

-- ===== 1. When it was really made ============================================
-- Only save_once sets this, for its own transaction. A browser cannot.
create function private.saved_at()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('amara.saved_at', true), '')::timestamptz, now())
$$;
revoke all on function private.saved_at() from public, anon;
grant execute on function private.saved_at() to authenticated, service_role;

-- Empty when nothing waited.
alter table public.activity_log
  add column saved_at timestamptz default nullif(private.saved_at(), now());

-- ===== 2. The keys ===========================================================
create table public.saved_once (
  key      uuid not null,
  by_user  uuid not null references auth.users on delete cascade,
  venue_id uuid not null references public.venues on delete cascade,
  action   text not null check (action ~ '^[a-z_]{1,40}$'),
  saved_at timestamptz not null,
  at       timestamptz not null default now(),
  primary key (by_user, key)
);
create index saved_once_venue_idx on public.saved_once (venue_id);
-- Nobody reads or writes it but save_once.
revoke all on public.saved_once from public, anon, authenticated;
alter table public.saved_once enable row level security;

-- ===== 3. Do it once =========================================================
-- p_waited: how many seconds it waited on the device.
-- Answers true when it was done now, false when it was already in.
create function private.save_once(
  p_venue_id uuid, p_key uuid, p_action text, p_args jsonb, p_waited integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_at   timestamptz;
begin
  if v_user is null or not private.is_member(p_venue_id) then
    raise exception 'This is for another job' using errcode = '42501';
  end if;
  if p_key is null or p_action is null or p_args is null or p_waited is null
     or jsonb_typeof(p_args) <> 'object' or p_waited < 0 then
    raise exception 'bad_save' using errcode = '22023';
  end if;
  if p_waited > 7 * 24 * 60 * 60 then
    raise exception 'too_old' using errcode = '22023';
  end if;
  v_at := now() - make_interval(secs => p_waited);
  -- The same key at the same moment waits here for the first to finish. If
  -- the save below is refused, the key goes with it.
  insert into public.saved_once (key, by_user, venue_id, action, saved_at)
  values (p_key, v_user, p_venue_id, p_action, v_at)
  on conflict (by_user, key) do nothing;
  if not found then return false; end if;

  perform set_config('amara.saved_at', v_at::text, true);
  case p_action
    when 'count' then
      perform private.inventory_count(p_venue_id, p_args ->> 'place', p_args -> 'lines');
    when 'ask' then
      perform private.inventory_ask(p_venue_id, p_args ->> 'place', p_args -> 'lines');
    when 'receive' then
      perform private.inventory_receive(p_venue_id, (p_args ->> 'item_id')::uuid,
        p_args -> 'fresh', (p_args ->> 'amount')::integer,
        p_args ->> 'case_word', (p_args ->> 'case_size')::integer);
    else
      raise exception 'bad_save' using errcode = '22023';
  end case;
  perform set_config('amara.saved_at', '', true);
  return true;
end;
$$;
create function public.save_once(
  p_venue_id uuid, p_key uuid, p_action text, p_args jsonb, p_waited integer)
returns boolean
language sql set search_path = ''
as $$ select private.save_once(p_venue_id, p_key, p_action, p_args, p_waited) $$;
revoke all on function public.save_once(uuid, uuid, text, jsonb, integer),
  private.save_once(uuid, uuid, text, jsonb, integer) from public, anon;
grant execute on function public.save_once(uuid, uuid, text, jsonb, integer),
  private.save_once(uuid, uuid, text, jsonb, integer) to authenticated;

-- ===== 4. The log says when it was made and when it came in ==================
-- As in 20261223140000_admin_place, with saved_at at the end.
drop function public.activity_list(uuid, uuid, bigint);
drop function private.activity_list(uuid, uuid, bigint);
create function private.activity_list(p_venue_id uuid, p_person uuid default null,
                                      p_before bigint default null)
returns table (id bigint, at timestamptz, actor_id uuid, actor text, action text,
               detail text, room text, about text, own boolean,
               amount_minor bigint, saved_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.sees_all(p_venue_id) then
    raise exception 'Only someone who sees everything can see the log' using errcode = '42501';
  end if;
  return query
    with page as (
      select l.*,
             case when l.record_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
                  then l.record_id::uuid end as rid
      from public.activity_log l
      where l.venue_id = p_venue_id
        and (p_person is null or l.actor_id = p_person)
        and (p_before is null or l.id < p_before)
      order by l.id desc
      limit 50
    )
    select p.id, p.at, p.actor_id, coalesce(am.full_name, au.email::text), p.action, p.detail,
      (select r.number from public.rooms r where r.venue_id = p_venue_id and r.id = case p.record_table
          when 'rooms' then p.rid
          when 'stays' then (select s.room_id from public.stays s where s.id = p.rid)
          when 'stay_charges' then (select s.room_id from public.stay_charges c
            join public.stays s on s.id = c.stay_id where c.id = p.rid)
          when 'payments' then (select coalesce(s.room_id, b.room_id) from public.payments y
            left join public.stays s on s.id = y.stay_id
            left join public.bookings b on b.id = y.booking_id where y.id = p.rid)
          when 'bookings' then (select b.room_id from public.bookings b where b.id = p.rid)
          when 'concierge_requests' then
            (select q.room_id from public.concierge_requests q where q.id = p.rid)
        end),
      case p.record_table
        when 'venue_members' then (select coalesce(m.full_name, u.email::text)
          from public.venue_members m join auth.users u on u.id = m.user_id
          where m.venue_id = p_venue_id and m.user_id = p.rid)
        when 'venue_invites' then (select coalesce(i.full_name, i.email)
          from public.venue_invites i where i.venue_id = p_venue_id and i.id = p.rid)
        when 'dishes' then (select d.name from public.dishes d
          where d.venue_id = p_venue_id and d.id = p.rid)
        when 'room_types' then (select t.name from public.room_types t
          where t.venue_id = p_venue_id and t.id = p.rid)
        when 'departments' then (select d.name from public.departments d
          where d.venue_id = p_venue_id and d.job = p.record_id)
      end,
      coalesce(p.record_table = 'venue_members' and p.rid = p.actor_id, false),
      coalesce(p.amount_minor, case p.record_table
        when 'payments' then (select y.amount_minor from public.payments y
          where y.venue_id = p_venue_id and y.id = p.rid)
        when 'stay_charges' then (select c.amount_minor from public.stay_charges c
          where c.venue_id = p_venue_id and c.id = p.rid)
      end),
      p.saved_at
    from page p
    left join public.venue_members am on am.venue_id = p_venue_id and am.user_id = p.actor_id
    left join auth.users au on au.id = p.actor_id
    order by p.id desc;
end;
$$;
create function public.activity_list(p_venue_id uuid, p_person uuid default null,
                                     p_before bigint default null)
returns table (id bigint, at timestamptz, actor_id uuid, actor text, action text,
               detail text, room text, about text, own boolean,
               amount_minor bigint, saved_at timestamptz)
language sql security invoker set search_path = ''
as $$ select * from private.activity_list(p_venue_id, p_person, p_before); $$;
revoke all on function private.activity_list(uuid, uuid, bigint),
  public.activity_list(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function private.activity_list(uuid, uuid, bigint),
  public.activity_list(uuid, uuid, bigint) to authenticated, service_role;
