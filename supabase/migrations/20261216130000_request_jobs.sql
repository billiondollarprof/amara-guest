-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216130000_request_jobs.sql: each request from a room's TV goes to
-- the job that does it, and the food the kitchen sends lands on the bill
-- (HOTEL-OPS.md item 3, OPEN 52).
--
--   private.request_job(kind)        'kitchen', 'housekeeping' or
--                                    'front_desk': who does this kind
--   private.may_serve(venue, kind)   this person does that job, or works the
--                                    desk (front desk and admin access pick up
--                                    anything, as a small hotel needs)
--   concierge_done(request)          now only for may_serve
--   request_served(request, items)   the kitchen marks room service done with
--                                    the dishes sent: each lands on the stay's
--                                    bill at the menu's price
--
-- Why: Anthony, 2026-12-16: "A request goes to the people with that job:
-- food to the kitchen ... Whatever a guest takes is recorded against them."
-- "The request lands on the Home screen of the job it belongs to, and
-- whoever is on picks it up and ticks it done." "Food given without
-- payment is entered by the kitchen, so front desk sees the balance."
-- Rhema's shape: the pharmacy dispenses and the drugs go on the bill.
--
-- Never: let a job tick another job's request; let anyone type a price (the
-- menu's price is used); charge a closed stay; charge twice for one tap
-- (the request row is locked, and a request done once stays done).
-- =============================================================================

-- ===== 1. Which job does which kind ==========================================
-- The same split as shared/src/concierge.ts (REQUEST_JOB).
create function private.request_job(p_kind text)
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

create function private.may_serve(p_venue_id uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.works_desk(p_venue_id)
      or private.has_role(p_venue_id, array[private.request_job(p_kind)])
$$;

revoke all on function private.request_job(text) from public, anon;
revoke all on function private.may_serve(uuid, text) from public, anon;
grant execute on function private.request_job(text) to authenticated, service_role;
grant execute on function private.may_serve(uuid, text) to authenticated, service_role;

-- ===== 2. Done: only the job it belongs to, or the desk ======================
create or replace function private.concierge_done(p_request_id uuid)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_kind  text;
  v_at    timestamptz;
begin
  select q.venue_id, q.kind, q.done_at into v_venue, v_kind, v_at
  from public.concierge_requests q where q.id = p_request_id
  for update;
  if v_venue is null or not private.may_serve(v_venue, v_kind) then
    raise exception 'You cannot mark this request' using errcode = '42501';
  end if;
  -- Done already: the first time stands, so a double tap does nothing.
  if v_at is not null then
    return v_at;
  end if;
  update public.concierge_requests
  set done_at = now(), done_by = (select auth.uid())
  where id = p_request_id
  returning done_at into v_at;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'concierge_done', 'concierge_requests', p_request_id::text);
  return v_at;
end;
$$;

-- ===== 3. Room service served, the dishes on the bill ========================
-- p_items: [{"dish": "<uuid>", "qty": 2}, ...], 0 to 20 lines, 1 to 20 each.
-- Nothing listed means served with nothing to charge. Returns the time it
-- was done; a second tap returns the first time and charges nothing.
create function private.request_served(p_request_id uuid, p_items jsonb)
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

revoke all on function private.request_served(uuid, jsonb) from public, anon;
grant execute on function private.request_served(uuid, jsonb) to authenticated;

-- ===== 4. The door ===========================================================
create function public.request_served(p_request_id uuid, p_items jsonb) returns timestamptz
language sql volatile security invoker set search_path = ''
as $$ select private.request_served(p_request_id, p_items); $$;
revoke all on function public.request_served(uuid, jsonb) from public, anon;
grant execute on function public.request_served(uuid, jsonb) to authenticated;
