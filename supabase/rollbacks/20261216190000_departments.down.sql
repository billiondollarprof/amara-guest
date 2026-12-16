-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216190000_departments: one kitchen menu again, no departments.
drop function public.set_department(uuid, text, text, text);
drop function private.set_department(uuid, text, text, text);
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
               'priceMinor', d.price_minor)
             order by d.sort_order, d.name)
      from (select * from public.dishes d
            where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
              and d.price_minor is not null and d.price_minor > 0
            order by d.sort_order, d.name limit 60) d
    ), '[]'::jsonb)
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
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
begin
  select r.* into v_room
  from private.tv_devices t join public.rooms r on r.id = t.room_id
  where t.token_hash = p_token_hash and t.room_id is not null;
  if v_room.id is null then
    return 'unknown';
  end if;
  select * into v_venue from public.venues where id = v_room.venue_id;
  if v_venue.kind <> 'hotel' or 'room_service' = any (v_venue.concierge_off) then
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
  -- The open stay, locked, so two presses at once cannot both pass.
  select s.id into v_stay from public.stays s
  where s.room_id = v_room.id and s.venue_id = v_room.venue_id and s.checked_out_at is null
  for update;
  if v_stay is null then
    return 'no_guest';
  end if;
  if exists (select 1 from public.concierge_requests q
             where q.stay_id = v_stay and q.kind = 'room_service' and q.done_at is null) then
    return 'asked';
  end if;
  if (select count(*) from public.concierge_requests q
      where q.stay_id = v_stay and q.asked_at > now() - interval '1 hour') >= 20 then
    return 'busy';
  end if;
  insert into public.concierge_requests (venue_id, room_id, stay_id, kind, items)
  values (v_room.venue_id, v_room.id, v_stay, 'room_service', (
    select jsonb_agg(jsonb_build_object('dish', d.id, 'qty', (e.line ->> 'qty')::integer,
                                        'name', d.name) order by e.n)
    from jsonb_array_elements(p_items) with ordinality as e(line, n)
    join public.dishes d on d.id = (e.line ->> 'dish')::uuid));
  insert into public.activity_log (venue_id, action, record_table, record_id)
  values (v_room.venue_id, 'concierge_asked', 'rooms', v_room.id::text);
  return 'ok';
end;
$$;

create or replace function private.request_served(p_request_id uuid, p_items jsonb)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  q       public.concierge_requests%rowtype;
  v_line  jsonb;
  v_dish  public.dishes%rowtype;
  v_qty   integer;
  v_id    uuid;
  v_at    timestamptz;
begin
  select * into q from public.concierge_requests where id = p_request_id for update;
  if q.id is null or not private.may_serve(q.venue_id, q.kind) then
    raise exception 'You cannot mark this request' using errcode = '42501';
  end if;
  if q.kind <> 'room_service' then
    raise exception 'not_food' using errcode = '22023';
  end if;
  if q.done_at is not null then
    return q.done_at;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 20 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 0 and not exists (
       select 1 from public.stays
       where id = q.stay_id and venue_id = q.venue_id and checked_out_at is null) then
    raise exception 'stay_closed' using errcode = '22023';
  end if;

  for v_line in select * from jsonb_array_elements(p_items) loop
    begin
      v_qty := (v_line ->> 'qty')::integer;
      select * into v_dish from public.dishes
      where id = (v_line ->> 'dish')::uuid and venue_id = q.venue_id and archived_at is null;
    exception when others then
      raise exception 'bad_items' using errcode = '22023';
    end;
    if v_dish.id is null or v_qty is null or v_qty not between 1 and 20 then
      raise exception 'bad_items' using errcode = '22023';
    end if;
    if v_dish.price_minor is null or v_dish.price_minor < 1 then
      raise exception 'no_price' using errcode = '22023';
    end if;
    insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by)
    values (q.venue_id, q.stay_id,
            left(case when v_qty > 1 then v_qty || ' × ' else '' end || btrim(v_dish.name), 60),
            'kitchen', v_dish.price_minor * v_qty, v_user)
    returning id into v_id;
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (q.venue_id, v_user, 'charge_added', 'stay_charges', v_id::text);
  end loop;

  update public.concierge_requests
  set done_at = now(), done_by = v_user
  where id = p_request_id
  returning done_at into v_at;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (q.venue_id, v_user, 'concierge_done', 'concierge_requests', p_request_id::text);
  return v_at;
end;
$$;

create or replace function private.request_job(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind = 'room_service' then 'kitchen'
    when p_kind in ('towels', 'pillows', 'toiletries', 'cleaning', 'laundry') then 'housekeeping'
    else 'front_desk'
  end
$$;

create or replace function private.concierge_kinds()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['towels', 'pillows', 'toiletries', 'cleaning', 'laundry', 'room_service',
               'wake_up', 'late_checkout', 'taxi', 'airport', 'call_me']::text[]
$$;

alter table public.concierge_requests drop constraint concierge_requests_items_check;
alter table public.concierge_requests
  add constraint concierge_requests_items_check
    check (items is null or (kind = 'room_service' and jsonb_typeof(items) = 'array'
                             and jsonb_array_length(items) between 1 and 20));
revoke insert (department), update (department) on public.dishes from authenticated;
alter table public.dishes drop column department;
drop trigger venues_departments on public.venues;
drop function private.departments_seed();
drop table public.departments;
