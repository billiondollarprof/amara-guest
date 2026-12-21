-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261221140000_order_stages.sql: a guest's order has stages and arrives
-- complete (REVIEW-2026-12-21 I5, I9).
--
-- Why: Anthony, 2026-12-21: the kitchen or bar sees exactly what the guest
-- ordered, with the counts the guest chose, and does not change the counts.
-- A dish that cannot be supplied is marked so, and is not charged. The stages
-- are the ones hotels use: New, In progress, Ready, then Served (done_at).
--
-- What it does:
--   1. concierge_requests gets stage (new, in_progress, ready) and cant (the
--      dishes the kitchen cannot supply).
--   2. request_stage moves an order along, forward only, by its own job.
--   3. request_cant marks or clears one dish of an order as "Can't supply".
--   4. request_served: for an order from the TV or a phone call (it has
--      items), what is charged is what the guest ordered, less the cant
--      dishes. The counts sent by the screen are ignored. An order with no
--      items still takes the ticked list, as before.
--
-- Never: let staff change a count; charge a dish marked cant; move a stage
-- back; touch another job's request.
-- =============================================================================

alter table public.concierge_requests
  add column stage text not null default 'new'
    constraint concierge_requests_stage_check check (stage in ('new', 'in_progress', 'ready')),
  add column stage_at timestamptz,
  add column cant uuid[] not null default '{}';

-- ===== 1. Move an order along ================================================
create function private.request_stage(p_request_id uuid, p_stage text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  q public.concierge_requests%rowtype;
begin
  if p_stage not in ('in_progress', 'ready') then
    raise exception 'bad_stage' using errcode = '22023';
  end if;
  select * into q from public.concierge_requests where id = p_request_id for update;
  if q.id is null or not private.may_serve(q.venue_id, q.kind) then
    raise exception 'You cannot mark this request' using errcode = '42501';
  end if;
  if q.done_at is not null then
    raise exception 'already_done' using errcode = '22023';
  end if;
  -- Forward only, and the same stage twice changes nothing.
  if q.stage = p_stage
     or (q.stage = 'ready') then
    return q.stage;
  end if;
  update public.concierge_requests
  set stage = p_stage, stage_at = now()
  where id = p_request_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (q.venue_id, (select auth.uid()), 'concierge_stage', 'concierge_requests',
          p_request_id::text);
  return p_stage;
end;
$$;

-- ===== 2. "Can't supply" for one dish of an order ============================
create function private.request_cant(p_request_id uuid, p_dish uuid, p_cant boolean)
returns uuid[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  q     public.concierge_requests%rowtype;
  v_new uuid[];
begin
  select * into q from public.concierge_requests where id = p_request_id for update;
  if q.id is null or not private.may_serve(q.venue_id, q.kind) then
    raise exception 'You cannot mark this request' using errcode = '42501';
  end if;
  if q.done_at is not null then
    raise exception 'already_done' using errcode = '22023';
  end if;
  -- Only a dish the guest ordered.
  if q.items is null or not exists (
       select 1 from jsonb_array_elements(q.items) e where (e ->> 'dish')::uuid = p_dish) then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  v_new := array_remove(q.cant, p_dish);
  if p_cant then
    v_new := v_new || p_dish;
  end if;
  update public.concierge_requests set cant = v_new where id = p_request_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (q.venue_id, (select auth.uid()), 'concierge_cant', 'concierge_requests',
          p_request_id::text);
  return v_new;
end;
$$;

-- ===== 3. Served: an order is charged as ordered =============================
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
$$;

-- ===== 4. The doors ==========================================================
revoke all on function private.request_stage(uuid, text) from public, anon;
revoke all on function private.request_cant(uuid, uuid, boolean) from public, anon;
grant execute on function private.request_stage(uuid, text) to authenticated;
grant execute on function private.request_cant(uuid, uuid, boolean) to authenticated;

create function public.request_stage(p_request_id uuid, p_stage text) returns text
language sql volatile security invoker set search_path = ''
as $$ select private.request_stage(p_request_id, p_stage); $$;
create function public.request_cant(p_request_id uuid, p_dish uuid, p_cant boolean)
returns uuid[]
language sql volatile security invoker set search_path = ''
as $$ select private.request_cant(p_request_id, p_dish, p_cant); $$;
revoke all on function public.request_stage(uuid, text) from public, anon;
revoke all on function public.request_cant(uuid, uuid, boolean) from public, anon;
grant execute on function public.request_stage(uuid, text) to authenticated;
grant execute on function public.request_cant(uuid, uuid, boolean) to authenticated;
