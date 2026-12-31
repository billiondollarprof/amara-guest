-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261231170000_stock_sales.sql: a drink sold takes its stock off by itself
-- (docs/product/INVENTORY.md stage 1).
--
--   stock_dishes     which stock a drink on the menu comes from
--   inventory_link   sets it, by admin
--   stay_charges     now says which dish a line was, and how many
--
-- Why: Anthony, 2026-12-14: what is left is what was given less what was sold.
-- A line taken off a bill puts its stock back, and restoring it takes it again.
--
-- Never: stop a sale for want of stock; guess the drink from the words on a bill.
-- Undo: supabase/rollbacks/20261231170000_stock_sales.down.sql
-- =============================================================================

-- ===== 1. The tables =========================================================
alter table public.dishes add constraint dishes_id_venue_key unique (id, venue_id);
create table public.stock_dishes (
  dish_id  uuid primary key,
  venue_id uuid not null references public.venues on delete cascade,
  -- Null: this drink's stock is not followed.
  item_id  uuid,
  takes    integer not null check (takes between 1 and 200),
  foreign key (dish_id, venue_id) references public.dishes (id, venue_id) on delete cascade,
  foreign key (item_id, venue_id) references public.stock_items (id, venue_id) on delete cascade
);
create index stock_dishes_item_idx on public.stock_dishes (item_id);

alter table public.stay_charges
  add column dish_id uuid references public.dishes on delete set null,
  add column dish_qty integer check (dish_qty between 1 and 20);
alter table public.stock_lines
  add column charge_id uuid references public.stay_charges on delete set null;
create index stock_lines_charge_idx on public.stock_lines (charge_id) where charge_id is not null;

revoke all on public.stock_dishes from public, anon, authenticated;
grant select on public.stock_dishes to authenticated;
alter table public.stock_dishes enable row level security;
create policy stock_dishes_read on public.stock_dishes for select to authenticated
  using (private.sees_stock(venue_id, 'bar') or private.sees_stock(venue_id, 'store'));

-- ===== 2. Which stock a drink on the menu comes from, by admin ===============
-- p_sold_as: 'bottle' takes the whole bottle, 'pour' one shot or glass.
-- p_item_id null stops following it.
create function private.inventory_link(
  p_venue_id uuid, p_dish_id uuid, p_item_id uuid, p_sold_as text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.stock_items%rowtype;
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only admin access can do this' using errcode = '42501';
  end if;
  if p_sold_as is null or p_sold_as not in ('bottle', 'pour') or not exists (
       select 1 from public.dishes
       where id = p_dish_id and venue_id = p_venue_id and department = 'bar') then
    raise exception 'bad_item' using errcode = '22023';
  end if;
  if p_item_id is not null then
    select * into v_item from public.stock_items where id = p_item_id and venue_id = p_venue_id;
    if v_item.id is null then raise exception 'bad_item' using errcode = '22023'; end if;
  end if;
  insert into public.stock_dishes (dish_id, venue_id, item_id, takes)
  values (p_dish_id, p_venue_id, p_item_id,
          case when p_sold_as = 'bottle' then coalesce(v_item.pack_size, 1) else 1 end)
  on conflict (dish_id) do update set item_id = excluded.item_id, takes = excluded.takes;
end;
$$;

-- ===== 3. A sale takes the stock off by itself ===============================
create function private.sale_moves_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item uuid;
  v_take integer;
  v_line bigint;
begin
  if tg_op = 'INSERT' then
    if new.dish_id is null or new.dish_qty is null then return new; end if;
    select d.item_id, d.takes * new.dish_qty into v_item, v_take
    from public.stock_dishes d
    where d.dish_id = new.dish_id and d.venue_id = new.venue_id and d.item_id is not null;
  elsif (old.archived_at is null) = (new.archived_at is null) then
    return new;
  else
    -- Off the bill or back on it: what this very sale took, even if the drink
    -- has been set up differently since.
    select s.item_id, -s.change into v_item, v_take from public.stock_lines s
    where s.charge_id = new.id and s.why = 'sold' order by s.id limit 1;
  end if;
  if v_item is null then return new; end if;
  perform private.stock_hold(new.venue_id, 'bar');
  if new.archived_at is null then
    v_line := private.stock_move(new.venue_id, v_item, 'bar', 'sold', -v_take);
  else
    v_line := private.stock_move(new.venue_id, v_item, 'bar', 'unsold', v_take);
  end if;
  update public.stock_lines set charge_id = new.id where id = v_line;
  return new;
end;
$$;
create trigger stay_charges_stock after insert or update of archived_at on public.stay_charges
  for each row execute function private.sale_moves_stock();

-- The two ways a menu line goes on a bill now say which dish it was. Nothing
-- else in them changed.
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
    insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by,
                                     dish_id, dish_qty)
    values (q.venue_id, q.stay_id,
            left(case when v_qty > 1 then v_qty || ' × ' else '' end || btrim(v_dish.name), 60),
            v_job, v_dish.price_minor * v_qty, v_user, v_dish.id, v_qty)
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
  v_dish  uuid;
  v_qty   integer;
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
    -- Picked from the menu: which dish and how many, so its stock comes off.
    v_dish := null;
    v_qty := null;
    if v_line ->> 'dish' is not null then
      if coalesce(v_line ->> 'qty', '') !~ '^([1-9]|1[0-9]|20)$' then
        raise exception 'bad_items' using errcode = '22023';
      end if;
      v_qty := (v_line ->> 'qty')::integer;
      select d.id into v_dish from public.dishes d
      where d.id::text = v_line ->> 'dish' and d.venue_id = v_venue
        and d.department = v_area and d.archived_at is null;
      if v_dish is null then
        raise exception 'bad_items' using errcode = '22023';
      end if;
    end if;
    insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by,
                                     dish_id, dish_qty)
    values (v_venue, p_stay_id, v_what, v_area, v_minor, v_user, v_dish, v_qty)
    returning id into v_id;
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (v_venue, v_user, 'charge_added', 'stay_charges', v_id::text);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$function$;

-- ===== 4. What the app calls =================================================
create function public.inventory_link(
  p_venue_id uuid, p_dish_id uuid, p_item_id uuid, p_sold_as text) returns void
language sql set search_path = ''
as $$ select private.inventory_link(p_venue_id, p_dish_id, p_item_id, p_sold_as) $$;
revoke all on function public.inventory_link(uuid, uuid, uuid, text),
  private.inventory_link(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.inventory_link(uuid, uuid, uuid, text),
  private.inventory_link(uuid, uuid, uuid, text) to authenticated;
revoke all on function private.sale_moves_stock() from public, anon, authenticated;
