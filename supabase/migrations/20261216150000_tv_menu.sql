-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216150000_tv_menu.sql: the kitchen's menu on a room's TV (HOTEL-OPS.md
-- item 4). The guest picks dishes with the remote and sends the order; the
-- kitchen sees what was ordered and sends it up.
--
--   concierge_requests.items  for room service ordered from the TV: the
--                             dishes, how many, and each dish's name from
--                             the menu: [{ dish, qty, name }]
--   tv_concierge(token)       now also gives "menu": the hotel's dishes the
--                             TV may offer (priced, not sold out, not
--                             archived), with their prices
--   tv_order(token, items)    (Worker only) a guest orders from the menu
--
-- Why: Anthony, 2026-12-16: "the kitchen menu on the TV", and the order goes
-- to the kitchen, who ticks what went up so the price lands on the bill
-- (request_served, 20261216130000). The TV sends dish ids and counts only:
-- the price always comes from the menu here, never from the TV.
--
-- Never: take a price, a name or free text from a TV; take a dish of another
-- venue, a sold out or unpriced one; take an order from an empty room or a
-- restaurant's screen; put anything on the bill from the TV alone (the
-- kitchen does, when it sends the food).
-- =============================================================================

-- ===== 1. What an order may hold ==============================================
-- 1 to 20 lines, each { dish: uuid, qty: 1 to 20 }, nothing else.
create function private.order_items_ok(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or (
    jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) between 1 and 20
    and not exists (
      select 1 from jsonb_array_elements(p) e
      -- CASE, so the keys of something that is not an object are never read.
      where case
        when jsonb_typeof(e) <> 'object' then true
        when (select count(*) from jsonb_object_keys(e)) <> 2 then true
        when coalesce(e ->> 'dish', '')
             !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then true
        when coalesce(jsonb_typeof(e -> 'qty'), '') <> 'number' then true
        else coalesce(e ->> 'qty', '') !~ '^([1-9]|1[0-9]|20)$'
      end
    )
  )
$$;

-- Kept with the name of each dish as the menu had it, so staff read the
-- order even after the dish is renamed or taken off the menu.
alter table public.concierge_requests
  add column items jsonb
    check (items is null or (kind = 'room_service' and jsonb_typeof(items) = 'array'
                             and jsonb_array_length(items) between 1 and 20));

-- ===== 2. What a TV's Concierge offers, with the menu ==========================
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

-- ===== 3. A guest orders from the menu ========================================
-- The same words as tv_ask: ok, asked (an order is already waiting), busy,
-- off, no_guest, bad, unknown; and sold_out when a dish went off the menu
-- while the guest was choosing.
create function private.tv_order(p_token_hash text, p_items jsonb)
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

-- ===== 4. The doors ===========================================================
create function public.tv_order(p_token_hash text, p_items jsonb) returns text
language sql volatile security invoker set search_path = ''
as $$ select private.tv_order(p_token_hash, p_items); $$;

revoke all on function private.order_items_ok(jsonb) from public, anon;
grant execute on function private.order_items_ok(jsonb) to authenticated, service_role;
revoke all on function private.tv_order(text, jsonb), public.tv_order(text, jsonb)
  from public, anon, authenticated;
grant execute on function private.tv_order(text, jsonb), public.tv_order(text, jsonb)
  to service_role;
