-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215010000_opinions.sql: Private Opinions (BUILD 4.1, PLAN.md item 6).
-- A guest scans the QR code on the TV, taps an emoji and may add a note.
--
-- How the phone is tied to the right place, with nobody signed in: every
-- stay and every room has its own long random code, opinion_code. The TV
-- puts it in the QR code (/o/?c=...). Whoever holds the code is in that
-- room, so they may drop an opinion for that stay (hotel) or that screen
-- (restaurant). The Worker calls opinion_where and opinion_drop with the
-- service key; nothing here is open to anon.
--
-- Why a code per stay: the next guest in the room gets a new one, so a
-- photo of last week's QR code drops nothing on this week's stay.
-- Never: send a guest's name or phone to the phone page; let staff write,
-- change or delete an opinion; let one venue read another's; take more
-- than one opinion per hotel stay.
-- =============================================================================

-- ===== 1. The codes ===========================================================
-- A new random code for every existing and future row (122 random bits).
alter table public.stays
  add column opinion_code text not null default replace(gen_random_uuid()::text, '-', '');
alter table public.rooms
  add column opinion_code text not null default replace(gen_random_uuid()::text, '-', '');
create unique index stays_opinion_code_idx on public.stays (opinion_code);
create unique index rooms_opinion_code_idx on public.rooms (opinion_code);

-- ===== 2. The opinions ========================================================
create table public.opinions (
  id          uuid primary key default gen_random_uuid(),
  venue_id    uuid not null references public.venues (id) on delete cascade,
  room_id     uuid not null references public.rooms (id) on delete cascade,
  stay_id     uuid references public.stays (id) on delete cascade,
  mood        smallint not null check (mood between 1 and 5),
  note        text check (note is null or char_length(note) between 1 and 1000),
  created_at  timestamptz not null default now()
);
-- One opinion per hotel stay; a restaurant screen takes many.
create unique index opinions_one_per_stay_idx on public.opinions (stay_id) where stay_id is not null;
create index opinions_venue_idx on public.opinions (venue_id, created_at desc);
create index opinions_room_idx on public.opinions (room_id, created_at desc);

revoke all on public.opinions from public, anon, authenticated;
alter table public.opinions enable row level security;
grant select on public.opinions to authenticated;
grant select, insert on public.opinions to service_role;
create policy opinions_read on public.opinions
  for select to authenticated
  using ((select private.is_member(venue_id)));

-- ===== 3. "Where does this code lead?" ========================================
-- The venue's name and kind for the page's first line, and whether this
-- stay has already given its opinion. Null for a code that is unknown, a
-- removed screen, or a stay that ended over 7 days ago.
create function private.opinion_where(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('venue', ve.name, 'kind', ve.kind,
              'already', exists (select 1 from public.opinions o where o.stay_id = s.id))
     from public.stays s
     join public.venues ve on ve.id = s.venue_id
     where s.opinion_code = p_code and ve.kind = 'hotel'
       and (s.checked_out_at is null or s.checked_out_at > now() - interval '7 days')),
    (select jsonb_build_object('venue', ve.name, 'kind', ve.kind, 'already', false)
     from public.rooms r
     join public.venues ve on ve.id = r.venue_id
     where r.opinion_code = p_code and ve.kind = 'restaurant' and r.archived_at is null)
  )
$$;

-- ===== 4. Dropping an opinion =================================================
-- Answers one word: ok, unknown, already (this stay has one), busy (this
-- screen took 30 in the last hour), or bad (a mood outside 1 to 5).
create function private.opinion_drop(p_code text, p_mood int, p_note text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  stay  public.stays%rowtype;
  room  public.rooms%rowtype;
  v_note text;
  made  uuid;
begin
  if p_mood is null or p_mood not between 1 and 5 then return 'bad'; end if;
  -- One line of plain text, at most 1000 characters; empty is no note.
  v_note := nullif(left(btrim(regexp_replace(coalesce(p_note, ''), '[[:space:][:cntrl:]]+', ' ', 'g')), 1000), '');
  v_note := nullif(btrim(v_note), '');

  -- A hotel stay: lock it, so two taps at once cannot both get in.
  select s.* into stay from public.stays s
  join public.venues ve on ve.id = s.venue_id
  where s.opinion_code = p_code and ve.kind = 'hotel'
    and (s.checked_out_at is null or s.checked_out_at > now() - interval '7 days')
  for update of s;
  if found then
    if exists (select 1 from public.opinions where stay_id = stay.id) then return 'already'; end if;
    insert into public.opinions (venue_id, room_id, stay_id, mood, note)
    values (stay.venue_id, stay.room_id, stay.id, p_mood, v_note) returning id into made;
    insert into public.activity_log (venue_id, action, record_table, record_id)
    values (stay.venue_id, 'opinion_dropped', 'opinions', made::text);
    return 'ok';
  end if;

  -- A restaurant screen: many diners, but not a flood.
  select r.* into room from public.rooms r
  join public.venues ve on ve.id = r.venue_id
  where r.opinion_code = p_code and ve.kind = 'restaurant' and r.archived_at is null
  for update of r;
  if not found then return 'unknown'; end if;
  if (select count(*) from public.opinions
      where room_id = room.id and created_at > now() - interval '1 hour') >= 30 then
    return 'busy';
  end if;
  insert into public.opinions (venue_id, room_id, mood, note)
  values (room.venue_id, room.id, p_mood, v_note) returning id into made;
  insert into public.activity_log (venue_id, action, record_table, record_id)
  values (room.venue_id, 'opinion_dropped', 'opinions', made::text);
  return 'ok';
end;
$$;

-- ===== 5. The Worker's doors ==================================================
create function public.opinion_where(p_code text) returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.opinion_where(p_code); $$;
create function public.opinion_drop(p_code text, p_mood int, p_note text) returns text
language sql security invoker set search_path = ''
as $$ select private.opinion_drop(p_code, p_mood, p_note); $$;

revoke all on function private.opinion_where(text), public.opinion_where(text),
  private.opinion_drop(text, int, text), public.opinion_drop(text, int, text)
  from public, anon, authenticated;
grant execute on function private.opinion_where(text), public.opinion_where(text),
  private.opinion_drop(text, int, text), public.opinion_drop(text, int, text)
  to service_role;

-- ===== 6. What a TV is shown: the code, and no card once answered =============
create or replace function private.tv_show(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', ve.kind,
    'thankYouMinutes', ve.thank_you_minutes,
    'currency', ve.currency,
    -- BUILD 3.4: a hotel guest who has been in the room 24 hours or more is
    -- asked "How is your stay so far?" on the TV. Only a yes or no leaves
    -- here: never the guest's name, and never when the stay began.
    'opinionsDue', coalesce(ve.kind = 'hotel' and s.checked_in_at <= now() - interval '24 hours'
      and not exists (select 1 from public.opinions o where o.stay_id = s.id), false),
    -- What the QR code carries: the stay's own code in a hotel (only while
    -- the card is due), the screen's code in a restaurant.
    'opinionsCode', case
      when ve.kind = 'restaurant' then r.opinion_code
      when s.checked_in_at <= now() - interval '24 hours'
        and not exists (select 1 from public.opinions o where o.stay_id = s.id)
        then s.opinion_code
    end,
    'details', jsonb_build_object(
      'wifiName', ve.wifi_name,
      'wifiPassword', ve.wifi_password,
      'breakfastFrom', coalesce(to_char(ve.breakfast_from, 'HH24:MI'), s.meal_times #>> '{breakfast,from}'),
      'breakfastTo', coalesce(to_char(ve.breakfast_to, 'HH24:MI'), s.meal_times #>> '{breakfast,to}'),
      'lunchFrom', coalesce(to_char(ve.lunch_from, 'HH24:MI'), s.meal_times #>> '{lunch,from}'),
      'lunchTo', coalesce(to_char(ve.lunch_to, 'HH24:MI'), s.meal_times #>> '{lunch,to}'),
      'dinnerFrom', coalesce(to_char(ve.dinner_from, 'HH24:MI'), s.meal_times #>> '{dinner,from}'),
      'dinnerTo', coalesce(to_char(ve.dinner_to, 'HH24:MI'), s.meal_times #>> '{dinner,to}'),
      'checkoutTime', to_char(ve.checkout_time, 'HH24:MI'),
      'dial', ve.dial_numbers
    ),
    'dishes', case when ve.kind = 'restaurant' then coalesce((
      select jsonb_agg(jsonb_build_object(
               'section', d.section, 'name', d.name,
               'priceMinor', d.price_minor, 'note', d.note)
             order by d.section, d.sort_order, d.name)
      from public.dishes d
      where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  join public.rooms r on r.id = t.room_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
$$;

revoke all on function private.tv_show(text) from public, anon, authenticated;
grant execute on function private.tv_show(text) to service_role;
