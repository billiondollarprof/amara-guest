-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261231090100_picture_labels.sql. Lost: the labels, the link from a dish
-- to its picture, and admins' titles. A dish's picture is put away with the
-- removed pictures.
drop trigger dishes_photo_left on public.dishes;
drop function private.dish_photo_left();
alter table public.dishes drop constraint dishes_photo_same_venue, drop column photo_id;
drop trigger venue_photos_room on public.venue_photos;
drop function private.venue_photos_room();
update public.venue_photos set archived_at = now() where label = 'dish' and archived_at is null;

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
  if new.role <> 'manager' then new.title := null; end if;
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
  set title = case when p_role = 'manager' then private.tidy_title(p_title) end,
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
      and not exists (select 1 from public.opinions o where o.stay_id = s.id), false),
    -- What the card's QR code carries: the stay's own code in a hotel, from
    -- check in until its opinion is given; the screen's code in a restaurant.
    'opinionsCode', case
      when ve.kind = 'restaurant' then r.opinion_code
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
$function$;


drop function public.picture_ticket(uuid, text, text, uuid);
drop function private.picture_ticket(uuid, text, text, uuid);
drop function private.plays_here(uuid, text, text, text);
drop index public.venue_photos_print_idx;
alter table public.venue_photos drop constraint venue_photos_id_venue,
  drop column label, drop column print, drop column for_dish;
update public.venue_members set title = null where role = 'admin';
update public.venue_invites set title = null where role = 'admin';
alter table public.venue_members drop constraint venue_members_title_job,
  add constraint venue_members_title_job check (title is null or role = 'manager');
alter table public.venue_invites drop constraint venue_invites_title_job,
  add constraint venue_invites_title_job check (title is null or role = 'manager');
