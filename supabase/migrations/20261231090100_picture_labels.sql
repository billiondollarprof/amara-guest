-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- 20261231090100_picture_labels.sql
-- What: each picture has a label that says where it plays; a dish has a picture;
-- the same picture is not uploaded twice; an admin may have a title.
-- Why: Anthony, 2026-12-30: one place to upload, no redundancy, the TVs draw from
-- there (PAIRING-SALES-SETUP.md section 5).
-- Never: let one venue's dish carry another venue's picture; play an advert in a
-- guest's room; give out a picture's fingerprint or ticket.

-- ===== 1. Each picture's label, and its fingerprint ============================
-- No label: added before labels, or by an old page. It plays wherever the
-- hotel's pictures play. 'dish': the picture of a dish.
alter table public.venue_photos
  add column label text constraint venue_photos_label_check check (label in
    ('rooms', 'restaurant', 'bar', 'gym', 'pool', 'cinema', 'lobby', 'outside', 'adverts', 'dish')),
  add column print text constraint venue_photos_print_check check (print ~ '^[0-9a-f]{64}$'),
  add column for_dish uuid references public.dishes (id) on delete set null,
  add constraint venue_photos_id_venue unique (id, venue_id);
create unique index venue_photos_print_idx on public.venue_photos (venue_id, print)
  where archived_at is null and print is not null;
create index venue_photos_for_dish_idx on public.venue_photos (for_dish) where for_dish is not null;
grant select (label) on public.venue_photos to authenticated;
grant update (label) on public.venue_photos to authenticated;

-- 4 to a label, however it gets there: added, moved, or put back.
create function private.venue_photos_room()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.label is distinct from old.label
     and (new.label is null or 'dish' in (new.label, coalesce(old.label, ''))) then
    raise exception 'bad_label' using errcode = '22023';
  end if;
  if new.label is null or new.label = 'dish' or new.archived_at is not null
     or (tg_op = 'UPDATE' and new.label is not distinct from old.label and old.archived_at is null) then
    return new;
  end if;
  perform 1 from public.venues where id = new.venue_id for update;
  if (select count(*) from public.venue_photos
      where venue_id = new.venue_id and label = new.label and id <> new.id
        and archived_at is null and (state = 'ready' or ticket_until > now())) >= 4 then
    raise exception 'label_full' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.venue_photos_room() from public, anon, authenticated;
create trigger venue_photos_room before insert or update of label, archived_at on public.venue_photos
  for each row execute function private.venue_photos_room();

-- ===== 2. A dish's picture =====================================================
alter table public.dishes add column photo_id uuid,
  add constraint dishes_photo_same_venue foreign key (photo_id, venue_id)
    references public.venue_photos (id, venue_id) on delete set null (photo_id);
create index dishes_photo_idx on public.dishes (photo_id) where photo_id is not null;
grant select (photo_id), update (photo_id) on public.dishes to authenticated;

-- The picture a dish no longer uses is put away, unless another dish has it.
-- It leaves the store after 30 days, as every removed picture does.
create function private.dish_photo_left()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.venue_photos p set archived_at = now()
  where p.id = old.photo_id and p.label = 'dish' and p.archived_at is null
    and not exists (select 1 from public.dishes d where d.photo_id = p.id);
  return null;
end;
$$;
revoke all on function private.dish_photo_left() from public, anon, authenticated;
create trigger dishes_photo_left after update of photo_id on public.dishes
  for each row when (old.photo_id is not null and new.photo_id is distinct from old.photo_id)
  execute function private.dish_photo_left();

-- ===== 3. "I want to add a picture", with its label and fingerprint ============
-- Answers {ticket} to upload with, or {already, id} when the venue has these
-- very bytes. For a dish, the picture that is there is used at once.
create function private.picture_ticket(p_venue_id uuid, p_label text, p_print text, p_dish_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_there public.venue_photos%rowtype;
  made public.venue_photos%rowtype;
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_label is null or p_print is null or (p_label = 'dish') <> (p_dish_id is not null) then
    raise exception 'bad_label' using errcode = '22023';
  end if;
  perform 1 from public.venues where id = p_venue_id for update;
  if p_dish_id is not null and not exists (
    select 1 from public.dishes where id = p_dish_id and venue_id = p_venue_id and archived_at is null) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_there from public.venue_photos
  where venue_id = p_venue_id and print = p_print and archived_at is null for update;
  if v_there.state = 'ready' then
    if p_dish_id is not null then
      update public.dishes set photo_id = v_there.id where id = p_dish_id;
    end if;
    return jsonb_build_object('already', coalesce(v_there.label, ''), 'id', v_there.id);
  end if;
  -- An upload that never finished gives its place to this one.
  if v_there.id is not null then
    update public.venue_photos set print = null, ticket = null, ticket_until = now()
    where id = v_there.id;
  end if;
  if (select count(*) from public.venue_photos
      where venue_id = p_venue_id and added_at > now() - interval '1 hour') >= 120 then
    raise exception 'too_many_tries' using errcode = '23514';
  end if;
  made.id := gen_random_uuid();
  insert into public.venue_photos
    (id, venue_id, object_key, sort_order, ticket, ticket_until, added_by, label, print, for_dish)
  values (made.id, p_venue_id, 'venues/' || p_venue_id || '/' || made.id,
    coalesce((select max(sort_order) + 1 from public.venue_photos where venue_id = p_venue_id), 0),
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
    now() + interval '10 minutes', (select auth.uid()), p_label, p_print, p_dish_id)
  returning * into made;
  return jsonb_build_object('id', made.id, 'ticket', made.ticket);
end;
$$;
create function public.picture_ticket(p_venue_id uuid, p_label text, p_print text, p_dish_id uuid default null)
returns jsonb
language sql security invoker set search_path = ''
as $$ select private.picture_ticket(p_venue_id, p_label, p_print, p_dish_id); $$;
revoke all on function private.picture_ticket(uuid, text, text, uuid),
  public.picture_ticket(uuid, text, text, uuid) from public, anon;
grant execute on function private.picture_ticket(uuid, text, text, uuid),
  public.picture_ticket(uuid, text, text, uuid) to authenticated;

-- ===== 4. Which pictures play on which TV ======================================
-- A room, a gym, a lobby: every picture but the adverts. A hotel's restaurant or
-- bar: its own. Advert TVs: the adverts, or with none the rest.
create function private.plays_here(p_venue_id uuid, p_label text, p_kind text, p_area text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_label = 'dish' then false
    when p_area in ('restaurant', 'bar') then p_label is not distinct from p_area
    when p_area = 'adverts' and exists (
      select 1 from public.venue_photos a
      where a.venue_id = p_venue_id and a.label = 'adverts' and a.state = 'ready' and a.archived_at is null)
      then p_label is not distinct from 'adverts'
    else p_label is distinct from 'adverts'
  end
$$;
revoke all on function private.plays_here(uuid, text, text, text) from public, anon, authenticated;

-- ===== 5. An admin may have a title: Owner / CEO, Managing Director ============
alter table public.venue_members drop constraint venue_members_title_job,
  add constraint venue_members_title_job check (title is null or role in ('manager', 'admin'));
alter table public.venue_invites drop constraint venue_invites_title_job,
  add constraint venue_invites_title_job check (title is null or role in ('manager', 'admin'));

-- ===== 6. The functions that read pictures and titles =========================
CREATE OR REPLACE FUNCTION private.member_ticks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  t record;
begin
  select * into t from private.job_ticks(new.role);
  new.can_desk   := coalesce(new.can_desk, t.desk);
  new.can_guests := coalesce(new.can_guests, t.guests);
  new.can_all    := coalesce(new.can_all, t.see_all);
  new.admin_access := new.admin_access or t.admin;
  -- A new job starts with that job's own answer on pairing. Somebody coming
  -- back after being taken off has just been given theirs by the invite.
  if tg_op = 'UPDATE' and new.role <> old.role and old.removed_at is null then
    new.can_pair := null;
  end if;
  new.can_pair := coalesce(new.can_pair, private.job_pairs(new.role));
  -- The owner, managers and admins always have everything.
  if new.role in ('owner', 'manager', 'admin') then
    new.can_desk := true; new.can_guests := true; new.can_all := true; new.admin_access := true;
    new.can_pair := true;
  end if;
  if new.role not in ('manager', 'admin') then new.title := null; end if;
  if new.role <> 'supervisor' then new.areas := '{}'; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.team_update_position(p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text, p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean, p_title text, p_areas text[], p_pair boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.team_update(p_venue_id, p_user_id, p_full_name, p_role,
                              p_desk, p_guests, p_all, p_admin);
  -- A new job drops what belonged to the old one, as the trigger does.
  update public.venue_members
  set title = case when p_role in ('manager', 'admin') then private.tidy_title(p_title) end,
      areas = case when p_role = 'supervisor' then coalesce(p_areas, '{}') else '{}' end,
      can_pair = p_role in ('manager', 'admin') or coalesce(p_pair, can_pair)
  where venue_id = p_venue_id and user_id = p_user_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.photo_ready(p_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare done public.venue_photos%rowtype;
begin
  update public.venue_photos set state = 'ready'
  where object_key = p_key and state = 'waiting' and ticket is null
  returning * into done;
  if not found then return false; end if;
  if done.for_dish is not null then
    update public.dishes set photo_id = done.id
    where id = done.for_dish and venue_id = done.venue_id and archived_at is null;
  end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (done.venue_id, done.added_by, 'photo_added', 'venue_photos', done.id::text);
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION private.tv_show(p_token_hash text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'kind', ve.kind,
    'thankYouMinutes', ve.thank_you_minutes,
    'currency', ve.currency,
    -- BUILD 3.4: a hotel guest who has been in the room 24 hours or more is
    -- asked "How is your stay so far?" on the TV. Only a yes or no leaves
    -- here: never the guest's name, and never when the stay began.
    'opinionsDue', coalesce(ve.kind = 'hotel' and s.checked_in_at <= now() - interval '24 hours'
      -- Nor again, once they said their room number on an area's code.
      and s.opinion_said_at is null
      and not exists (select 1 from public.opinions o where o.stay_id = s.id), false),
    -- What the card's QR code carries: the stay's own code in a hotel, from
    -- check in until its opinion is given; the screen's code in a restaurant.
    -- An area's TV carries its own code too (20261231090000_areas.sql).
    'area', r.area,
    'opinionsCode', case
      when ve.kind = 'restaurant' or r.area is not null then r.opinion_code
      when s.id is not null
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
      select jsonb_agg(jsonb_build_object('key', p.object_key, 'title', p.title, 'label', p.label)
             order by (p.label is not distinct from r.area) desc, p.sort_order, p.added_at)
      from public.venue_photos p
      where p.venue_id = ve.id and p.state = 'ready' and p.archived_at is null
        and private.plays_here(p.venue_id, p.label, ve.kind, r.area)
    ), '[]'::jsonb),
    'dishes', case when ve.kind = 'restaurant' or r.area in ('restaurant', 'bar') then coalesce((
      select jsonb_agg(jsonb_build_object(
               'section', d.section, 'name', d.name,
               'priceMinor', d.price_minor, 'note', d.note, 'photo', ph.object_key)
             order by d.section, d.sort_order, d.name)
      from public.dishes d
      left join public.venue_photos ph on ph.id = d.photo_id and ph.venue_id = d.venue_id
        and ph.state = 'ready' and ph.archived_at is null
      where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
        and (r.area is distinct from 'bar' or d.department = 'bar')
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  join public.rooms r on r.id = t.room_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
$function$;
