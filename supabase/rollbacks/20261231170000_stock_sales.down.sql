-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261231170000_stock_sales.sql. Every link from the menu to the stock,
-- and which dish a bill's line was, are lost.
drop trigger stay_charges_stock on public.stay_charges;
drop function private.sale_moves_stock();
drop function public.inventory_link(uuid, uuid, uuid, text);
drop function private.inventory_link(uuid, uuid, uuid, text);

CREATE OR REPLACE FUNCTION private.request_served(p_request_id uuid, p_items jsonb)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user  uuid := (select auth.uid());
  q       public.concierge_requests%rowtype;
  v_job   text;
  v_lines jsonb;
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
  if q.kind not in ('room_service', 'bar_service') then
    raise exception 'not_food' using errcode = '22023';
  end if;
  v_job := private.request_job(q.kind);
  if q.done_at is not null then
    return q.done_at;
  end if;
  -- An order that arrived with its dishes is charged as it arrived, less the
  -- ones that could not be supplied. The screen's counts are not trusted.
  if q.items is not null and jsonb_typeof(q.items) = 'array' and jsonb_array_length(q.items) > 0 then
    select coalesce(jsonb_agg(e), '[]'::jsonb) into v_lines
    from jsonb_array_elements(q.items) e
    where not ((e ->> 'dish')::uuid = any (q.cant));
  else
    v_lines := p_items;
  end if;
  if v_lines is null or jsonb_typeof(v_lines) <> 'array' or jsonb_array_length(v_lines) > 20 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  if jsonb_array_length(v_lines) > 0 and not exists (
       select 1 from public.stays
       where id = q.stay_id and venue_id = q.venue_id and checked_out_at is null) then
    raise exception 'stay_closed' using errcode = '22023';
  end if;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    begin
      v_qty := (v_line ->> 'qty')::integer;
      select * into v_dish from public.dishes
      where id = (v_line ->> 'dish')::uuid and venue_id = q.venue_id and archived_at is null;
    exception when others then
      raise exception 'bad_items' using errcode = '22023';
    end;
    if v_dish.id is null or v_qty is null or v_qty not between 1 and 20
       or v_dish.department <> v_job then
      raise exception 'bad_items' using errcode = '22023';
    end if;
    if v_dish.price_minor is null or v_dish.price_minor < 1 then
      raise exception 'no_price' using errcode = '22023';
    end if;
    insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by)
    values (q.venue_id, q.stay_id,
            left(case when v_qty > 1 then v_qty || ' × ' else '' end || btrim(v_dish.name), 60),
            v_job, v_dish.price_minor * v_qty, v_user)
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
$function$;

CREATE OR REPLACE FUNCTION private.add_charges(p_stay_id uuid, p_items jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user  uuid := (select auth.uid());
  v_venue uuid;
  v_line  jsonb;
  v_what  text;
  v_area  text;
  v_minor bigint;
  v_id    uuid;
  v_count integer := 0;
begin
  -- The stay row is locked, so two taps at the same moment cannot both pass.
  select venue_id into v_venue from public.stays
  where id = p_stay_id and checked_out_at is null
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if not private.works_desk(v_venue) then
    raise exception 'Only front desk or admin access can do this' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  for v_line in select value from jsonb_array_elements(p_items) loop
    v_what := nullif(regexp_replace(btrim(coalesce(v_line ->> 'what', '')), '\s+', ' ', 'g'), '');
    v_area := v_line ->> 'area';
    if v_what is null or char_length(v_what) > 60 then
      raise exception 'bad_what' using errcode = '22023';
    end if;
    if v_area is null or v_area not in ('kitchen', 'bar', 'laundry', 'other') then
      raise exception 'bad_area' using errcode = '22023';
    end if;
    -- Whole numbers of the smallest unit only: never "1.5", never a word.
    if coalesce(v_line ->> 'amount_minor', '') !~ '^[0-9]{1,12}$' then
      raise exception 'bad_amount' using errcode = '22023';
    end if;
    v_minor := (v_line ->> 'amount_minor')::bigint;
    if v_minor not between 1 and 100000000000 then
      raise exception 'bad_amount' using errcode = '22023';
    end if;
    -- Put on by this person in the last 30 seconds, before this list: a
    -- double tap. This list's own lines carry this moment, so they pass.
    if exists (select 1 from public.stay_charges
               where stay_id = p_stay_id and added_by = v_user and archived_at is null
                 and lower(what) = lower(v_what) and amount_minor = v_minor
                 and added_at > now() - interval '30 seconds' and added_at < now()) then
      raise exception 'just_added' using errcode = '23505';
    end if;
    insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by)
    values (v_venue, p_stay_id, v_what, v_area, v_minor, v_user)
    returning id into v_id;
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (v_venue, v_user, 'charge_added', 'stay_charges', v_id::text);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$function$;

alter table public.stock_lines drop column charge_id;
alter table public.stay_charges drop column dish_qty, drop column dish_id;
drop table public.stock_dishes;
alter table public.dishes drop constraint dishes_id_venue_key;
