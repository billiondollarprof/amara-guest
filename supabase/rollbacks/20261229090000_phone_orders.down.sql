-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- 20261229090000_phone_orders.down.sql: undoes 20261229090000_phone_orders.sql. The TV's
-- functions go back to holding their own rules, word for word as they were;
-- ordering from a phone goes. No data is touched.
drop function public.guest_concierge(text), public.guest_ask(text, text, text),
  public.guest_order(text, jsonb);
drop function private.guest_concierge(text), private.guest_ask(text, text, text),
  private.guest_order(text, jsonb);

create or replace function private.tv_concierge(p_token_hash text)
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
    ), '[]'::jsonb),
    'menu', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', d.id, 'section', d.section, 'name', d.name,
               'priceMinor', d.price_minor, 'department', d.department)
             order by d.department desc, d.sort_order, d.name)
      from (select * from public.dishes d
            where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
              and d.price_minor is not null and d.price_minor > 0
            order by d.department desc, d.sort_order, d.name limit 120) d
    ), '[]'::jsonb),
    'departments', coalesce((
      select jsonb_agg(jsonb_build_object('job', p.job, 'name', p.name, 'dial', p.dial)
             order by p.job desc)
      from public.departments p where p.venue_id = ve.id
    ), '[]'::jsonb)
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
$$;

create or replace function private.tv_ask(p_token_hash text, p_kind text, p_choice text)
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

create or replace function private.tv_order(p_token_hash text, p_items jsonb)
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
  v_line  jsonb;
  v_job   text;
  v_kind  text;
  v_jobs  text[];
begin
  select r.* into v_room
  from private.tv_devices t join public.rooms r on r.id = t.room_id
  where t.token_hash = p_token_hash and t.room_id is not null;
  if v_room.id is null then
    return 'unknown';
  end if;
  select * into v_venue from public.venues where id = v_room.venue_id;
  if v_venue.kind <> 'hotel' then
    return 'off';
  end if;
  if p_items is null or not private.order_items_ok(p_items) then
    return 'bad';
  end if;
  -- One line per dish: the same dish twice is a bad order.
  if (select count(distinct e ->> 'dish') from jsonb_array_elements(p_items) e)
     <> jsonb_array_length(p_items) then
    return 'bad';
  end if;
  for v_line in select * from jsonb_array_elements(p_items) loop
    if not exists (
         select 1 from public.dishes d
         where d.id = (v_line ->> 'dish')::uuid and d.venue_id = v_room.venue_id
           and d.archived_at is null) then
      return 'bad';
    end if;
    if not exists (
         select 1 from public.dishes d
         where d.id = (v_line ->> 'dish')::uuid and not d.sold_out
           and d.price_minor is not null and d.price_minor > 0) then
      return 'sold_out';
    end if;
  end loop;
  -- The departments this order goes to; either one switched off refuses it.
  select array_agg(distinct d.department) into v_jobs
  from jsonb_array_elements(p_items) e
  join public.dishes d on d.id = (e ->> 'dish')::uuid;
  if ('kitchen' = any (v_jobs) and 'room_service' = any (v_venue.concierge_off))
     or ('bar' = any (v_jobs) and 'bar_service' = any (v_venue.concierge_off)) then
    return 'off';
  end if;
  -- The open stay, locked, so two presses at once cannot both pass.
  select s.id into v_stay from public.stays s
  where s.room_id = v_room.id and s.venue_id = v_room.venue_id and s.checked_out_at is null
  for update;
  if v_stay is null then
    return 'no_guest';
  end if;
  if exists (select 1 from public.concierge_requests q
             where q.stay_id = v_stay and q.done_at is null
               and private.request_job(q.kind) = any (v_jobs)
               and q.kind in ('room_service', 'bar_service')) then
    return 'asked';
  end if;
  if (select count(*) from public.concierge_requests q
      where q.stay_id = v_stay and q.asked_at > now() - interval '1 hour')
     + cardinality(v_jobs) > 20 then
    return 'busy';
  end if;
  foreach v_job in array v_jobs loop
    v_kind := case v_job when 'bar' then 'bar_service' else 'room_service' end;
    insert into public.concierge_requests (venue_id, room_id, stay_id, kind, items)
    values (v_room.venue_id, v_room.id, v_stay, v_kind, (
      select jsonb_agg(jsonb_build_object('dish', d.id, 'qty', (e.line ->> 'qty')::integer,
                                          'name', d.name) order by e.n)
      from jsonb_array_elements(p_items) with ordinality as e(line, n)
      join public.dishes d on d.id = (e.line ->> 'dish')::uuid
      where d.department = v_job));
  end loop;
  insert into public.activity_log (venue_id, action, record_table, record_id)
  values (v_room.venue_id, 'concierge_asked', 'rooms', v_room.id::text);
  return 'ok';
end;
$$;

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

drop function private.room_offer(uuid, uuid), private.room_ask(uuid, uuid, text, text),
  private.room_order(uuid, uuid, jsonb);
