-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo of 20261221140000_order_stages.sql.
drop function if exists public.request_cant(uuid, uuid, boolean);
drop function if exists public.request_stage(uuid, text);
drop function if exists private.request_cant(uuid, uuid, boolean);
drop function if exists private.request_stage(uuid, text);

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
  v_job   text;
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
$$;

alter table public.concierge_requests
  drop column if exists cant,
  drop column if exists stage_at,
  drop column if exists stage;
