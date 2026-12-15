-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215030000_venue_photos.sql: each venue's own pictures for its TVs
-- (BUILD 3.2), kept in Cloudflare R2.
--
-- How an upload goes, with nobody trusting the phone:
--   1. An admin asks photo_ticket: a row is made, waiting, with a one-time
--      ticket good for 10 minutes.
--   2. The phone sends the picture to the Worker with that ticket. The
--      Worker spends it (photo_take), checks the bytes are a picture,
--      stores them in R2 under the row's own key, then photo_ready.
--   3. tv_show lists the ready pictures, in the admin's order.
-- Removed pictures stay 30 days (Put back works), then the Worker's
-- nightly clean up deletes them from R2 and here (photo_cleanup_list,
-- photo_cleanup_done), with uploads that never finished.
--
-- Never: let anyone but admin access add, retitle, order or remove; let
-- staff read a ticket; let one venue's ticket reach another's pictures;
-- keep more than 12 pictures a venue.
-- =============================================================================

-- ===== 1. The table ===========================================================
create table public.venue_photos (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references public.venues (id) on delete cascade,
  object_key    text not null unique,
  title         text check (title is null or char_length(title) between 1 and 40),
  sort_order    int not null default 0,
  state         text not null default 'waiting' check (state in ('waiting', 'ready')),
  ticket        text unique,
  ticket_until  timestamptz,
  added_by      uuid references auth.users (id) on delete set null,
  added_at      timestamptz not null default now(),
  archived_at   timestamptz
);
create index venue_photos_venue_idx on public.venue_photos (venue_id, sort_order);

revoke all on public.venue_photos from public, anon, authenticated;
alter table public.venue_photos enable row level security;
-- Everything but the ticket.
grant select (id, venue_id, object_key, title, sort_order, state, added_at, archived_at)
  on public.venue_photos to authenticated;
grant update (title, sort_order, archived_at) on public.venue_photos to authenticated;
grant select, insert, update, delete on public.venue_photos to service_role;

create policy venue_photos_read on public.venue_photos
  for select to authenticated
  using ((select private.is_member(venue_id)));
create policy venue_photos_change on public.venue_photos
  for update to authenticated
  using ((select private.is_admin(venue_id)))
  with check ((select private.is_admin(venue_id)));

-- A title is one tidy line; Put back is refused after 30 days.
create function private.venue_photos_tidy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.title := nullif(btrim(regexp_replace(coalesce(new.title, ''), '[[:space:][:cntrl:]]+', ' ', 'g')), '');
  return new;
end;
$$;
create trigger venue_photos_tidy
  before insert or update of title on public.venue_photos
  for each row execute function private.venue_photos_tidy();
create trigger venue_photos_too_late
  before update of archived_at on public.venue_photos
  for each row execute function private.too_late_to_put_back();
revoke all on function private.venue_photos_tidy() from public, anon, authenticated;

-- ===== 2. "I want to add a picture": a one-time ticket ========================
create function private.photo_ticket(p_venue_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  made public.venue_photos%rowtype;
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- One at a time per venue, so two admins cannot pass 12 together.
  perform 1 from public.venues where id = p_venue_id for update;
  if (select count(*) from public.venue_photos
      where venue_id = p_venue_id and archived_at is null
        and (state = 'ready' or ticket_until > now())) >= 12 then
    raise exception 'too_many_photos' using errcode = '23514';
  end if;
  if (select count(*) from public.venue_photos
      where venue_id = p_venue_id and added_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many_tries' using errcode = '23514';
  end if;
  made.id := gen_random_uuid();
  insert into public.venue_photos (id, venue_id, object_key, sort_order, ticket, ticket_until, added_by)
  values (made.id, p_venue_id, 'venues/' || p_venue_id || '/' || made.id,
    coalesce((select max(sort_order) + 1 from public.venue_photos where venue_id = p_venue_id), 0),
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
    now() + interval '10 minutes', (select auth.uid()))
  returning * into made;
  return jsonb_build_object('id', made.id, 'ticket', made.ticket);
end;
$$;
create function public.photo_ticket(p_venue_id uuid) returns jsonb
language sql security invoker set search_path = ''
as $$ select private.photo_ticket(p_venue_id); $$;

-- ===== 3. The Worker spends the ticket, then says the picture is in ===========
-- Null when the ticket is unknown, used or late. Spending it clears it.
create function private.photo_take(p_ticket text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  update public.venue_photos
  set ticket = null
  where ticket = p_ticket and ticket_until > now() and state = 'waiting' and archived_at is null
  returning jsonb_build_object('key', object_key, 'venue', venue_id)
$$;

create function private.photo_ready(p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare done public.venue_photos%rowtype;
begin
  update public.venue_photos set state = 'ready'
  where object_key = p_key and state = 'waiting' and ticket is null
  returning * into done;
  if not found then return false; end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (done.venue_id, done.added_by, 'photo_added', 'venue_photos', done.id::text);
  return true;
end;
$$;

-- ===== 4. The nightly clean up (the Worker deletes from R2 in between) ========
-- Removed over 30 days ago, or never finished after a day.
create function private.photo_cleanup_list()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select object_key from public.venue_photos
  where archived_at < now() - interval '30 days'
     or (state = 'waiting' and added_at < now() - interval '1 day')
  order by added_at
  limit 200
$$;

create function private.photo_cleanup_done(p_keys text[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare gone int;
begin
  insert into public.activity_log (venue_id, action, record_table, record_id)
  select venue_id, 'photo_deleted', 'venue_photos', id::text
  from public.venue_photos
  where object_key = any (p_keys) and archived_at < now() - interval '30 days';
  delete from public.venue_photos
  where object_key = any (p_keys)
    and (archived_at < now() - interval '30 days'
         or (state = 'waiting' and added_at < now() - interval '1 day'));
  get diagnostics gone = row_count;
  return gone;
end;
$$;

-- ===== 5. The Worker's doors, and the admin's ================================
create function public.photo_take(p_ticket text) returns jsonb
language sql security invoker set search_path = ''
as $$ select private.photo_take(p_ticket); $$;
create function public.photo_ready(p_key text) returns boolean
language sql security invoker set search_path = ''
as $$ select private.photo_ready(p_key); $$;
create function public.photo_cleanup_list() returns setof text
language sql security invoker set search_path = ''
as $$ select * from private.photo_cleanup_list(); $$;
create function public.photo_cleanup_done(p_keys text[]) returns int
language sql security invoker set search_path = ''
as $$ select private.photo_cleanup_done(p_keys); $$;

revoke all on function
  private.photo_ticket(uuid), public.photo_ticket(uuid),
  private.photo_take(text), public.photo_take(text),
  private.photo_ready(text), public.photo_ready(text),
  private.photo_cleanup_list(), public.photo_cleanup_list(),
  private.photo_cleanup_done(text[]), public.photo_cleanup_done(text[])
  from public, anon, authenticated;
grant execute on function private.photo_ticket(uuid), public.photo_ticket(uuid)
  to authenticated, service_role;
grant execute on function
  private.photo_take(text), public.photo_take(text),
  private.photo_ready(text), public.photo_ready(text),
  private.photo_cleanup_list(), public.photo_cleanup_list(),
  private.photo_cleanup_done(text[]), public.photo_cleanup_done(text[])
  to service_role;

-- ===== 6. What a TV is shown, now with the venue's pictures ==================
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
    -- The hotel's own pictures, in its order, once uploaded (BUILD 3.2).
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('key', p.object_key, 'title', p.title)
             order by p.sort_order, p.added_at)
      from public.venue_photos p
      where p.venue_id = ve.id and p.state = 'ready' and p.archived_at is null
    ), '[]'::jsonb),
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
