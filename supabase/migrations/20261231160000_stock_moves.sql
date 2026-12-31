-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261231160000_stock_moves.sql: the bar asks, the store gives, and the bar says
-- what arrived (docs/product/INVENTORY.md stage 1).
--
--   stock_asks, stock_ask_items   one list, from asked to arrived
--   inventory_ask / inventory_give / inventory_arrived / inventory_asks
--
-- Why: three taps by two people, both named: what was given and what arrived
-- are kept apart, so a bottle lost between them shows.
--
-- Never: give more than the store holds; let more arrive than was given; let
-- the same person's second tap move stock twice.
-- Undo: supabase/rollbacks/20261231160000_stock_moves.down.sql
-- =============================================================================

-- ===== 1. The tables =========================================================
create table public.stock_asks (
  id         uuid primary key default gen_random_uuid(),
  venue_id   uuid not null references public.venues on delete cascade,
  place      text not null check (place = 'bar'),
  -- Null when the storekeeper gave without being asked.
  asked_by   uuid references auth.users on delete set null,
  asked_at   timestamptz,
  given_by   uuid references auth.users on delete set null,
  given_at   timestamptz,
  arrived_by uuid references auth.users on delete set null,
  arrived_at timestamptz,
  unique (id, venue_id),
  check (arrived_at is null or given_at is not null),
  check (asked_at is not null or given_at is not null)
);
create index stock_asks_venue_idx on public.stock_asks (venue_id, place, coalesce(asked_at, given_at) desc);
-- One list waiting for the store at a time.
create unique index stock_asks_one_open on public.stock_asks (venue_id, place) where given_at is null;

create table public.stock_ask_items (
  ask_id   uuid not null,
  venue_id uuid not null references public.venues on delete cascade,
  item_id  uuid not null,
  asked    integer not null default 0 check (asked >= 0),
  given    integer check (given >= 0),
  arrived  integer check (arrived between 0 and given),
  primary key (ask_id, item_id),
  foreign key (ask_id, venue_id) references public.stock_asks (id, venue_id) on delete cascade,
  foreign key (item_id, venue_id) references public.stock_items (id, venue_id) on delete cascade
);
create index stock_ask_items_venue_idx on public.stock_ask_items (venue_id);

revoke all on public.stock_asks, public.stock_ask_items
  from public, anon, authenticated;
grant select on public.stock_asks, public.stock_ask_items to authenticated;
alter table public.stock_asks enable row level security;
alter table public.stock_ask_items enable row level security;
create policy stock_asks_read on public.stock_asks for select to authenticated
  using (private.sees_stock(venue_id, place) or private.sees_stock(venue_id, 'store'));
create policy stock_ask_items_read on public.stock_ask_items for select to authenticated
  using (private.sees_stock(venue_id, 'bar') or private.sees_stock(venue_id, 'store'));
-- ===== 2. The bar asks =======================================================
create function private.inventory_ask(p_venue_id uuid, p_place text, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_open public.stock_asks%rowtype;
  v_id   uuid;
begin
  if p_place is distinct from 'bar' then
    raise exception 'bad_place' using errcode = '22023';
  end if;
  perform private.stock_begin(p_venue_id, p_place);
  select * into v_open from public.stock_asks
  where venue_id = p_venue_id and place = p_place and given_at is null;
  if v_open.id is not null then
    raise exception '%', case when v_open.asked_by = (select auth.uid())
      and v_open.asked_at > now() - interval '30 seconds'
      then 'just_asked' else 'still_waiting' end using errcode = '23505';
  end if;
  insert into public.stock_asks (venue_id, place, asked_by, asked_at)
  values (p_venue_id, p_place, (select auth.uid()), now()) returning id into v_id;
  insert into public.stock_ask_items (ask_id, venue_id, item_id, asked)
  select v_id, p_venue_id, i.id, l.n
  from private.stock_ask_lines(p_lines, 'amount', 1) l
  join public.stock_items i on i.id = l.item_id and i.venue_id = p_venue_id
   and l.n % i.pack_size = 0;
  if (select count(*) from public.stock_ask_items where ask_id = v_id)
     <> jsonb_array_length(p_lines) then
    raise exception 'bad_item' using errcode = '22023';
  end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'stock_asked', 'stock_asks', v_id::text);
  return v_id;
end;
$$;

-- ===== 3. The store gives: all of it, part of it, or without being asked =====
create function private.inventory_give(p_venue_id uuid, p_ask_id uuid, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_ask  public.stock_asks%rowtype;
  v_line record;
  v_here integer;
begin
  perform private.stock_begin(p_venue_id, 'store');
  if p_ask_id is not null then
    select * into v_ask from public.stock_asks
    where id = p_ask_id and venue_id = p_venue_id for update;
    if v_ask.id is null then raise exception 'bad_ask' using errcode = '22023'; end if;
    if v_ask.given_at is not null then
      raise exception 'already_given' using errcode = '23505';
    end if;
    update public.stock_asks set given_by = v_user, given_at = now() where id = v_ask.id;
  else
    if exists (select 1 from public.stock_asks
               where venue_id = p_venue_id and asked_at is null and given_by = v_user
                 and given_at > now() - interval '30 seconds') then
      raise exception 'just_given' using errcode = '23505';
    end if;
    insert into public.stock_asks (venue_id, place, given_by, given_at)
    values (p_venue_id, 'bar', v_user, now()) returning * into v_ask;
  end if;

  for v_line in select l.item_id, l.n, i.pack_size
                from private.stock_ask_lines(p_lines, 'amount', 0) l
                left join public.stock_items i on i.id = l.item_id and i.venue_id = p_venue_id
                order by l.item_id loop
    if v_line.pack_size is null or v_line.n % v_line.pack_size <> 0 then
      raise exception 'bad_item' using errcode = '22023';
    end if;
    select here into v_here from public.stock_levels
    where item_id = v_line.item_id and place = 'store';
    if v_line.n > coalesce(v_here, 0) then
      raise exception 'not_enough' using errcode = '22023';
    end if;
    insert into public.stock_ask_items (ask_id, venue_id, item_id, given)
    values (v_ask.id, p_venue_id, v_line.item_id, v_line.n)
    on conflict (ask_id, item_id) do update set given = excluded.given;
    if v_line.n > 0 then
      perform private.stock_move(p_venue_id, v_line.item_id, 'store', 'given', -v_line.n);
    end if;
  end loop;
  -- Asked for and left off the list: none was given, and it says so.
  update public.stock_ask_items set given = 0 where ask_id = v_ask.id and given is null;
  -- Nothing to carry over: the list is finished here.
  if not exists (select 1 from public.stock_ask_items where ask_id = v_ask.id and given > 0) then
    if p_ask_id is null then raise exception 'bad_lines' using errcode = '22023'; end if;
    update public.stock_ask_items set arrived = 0 where ask_id = v_ask.id;
    update public.stock_asks set arrived_at = now() where id = v_ask.id;
  end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'stock_given', 'stock_asks', v_ask.id::text);
  return v_ask.id;
end;
$$;

-- ===== 4. The bar says what arrived ==========================================
-- Answers how many units were short, all drinks together.
create function private.inventory_arrived(p_venue_id uuid, p_ask_id uuid, p_lines jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ask   public.stock_asks%rowtype;
  v_line  record;
  v_short integer;
begin
  perform private.stock_begin(p_venue_id, 'bar');
  select * into v_ask from public.stock_asks
  where id = p_ask_id and venue_id = p_venue_id and place = 'bar' for update;
  if v_ask.id is null or v_ask.given_at is null then
    raise exception 'bad_ask' using errcode = '22023';
  end if;
  if v_ask.arrived_at is not null then
    raise exception 'already_arrived' using errcode = '23505';
  end if;
  for v_line in select l.item_id, l.n, g.given, i.pack_size
                from private.stock_ask_lines(p_lines, 'amount', 0) l
                left join public.stock_ask_items g on g.ask_id = v_ask.id and g.item_id = l.item_id
                left join public.stock_items i on i.id = g.item_id order by l.item_id loop
    if v_line.given is null or v_line.n % v_line.pack_size <> 0 then
      raise exception 'bad_item' using errcode = '22023';
    end if;
    if v_line.n > v_line.given then
      raise exception 'more_than_given' using errcode = '22023';
    end if;
    update public.stock_ask_items set arrived = v_line.n
    where ask_id = v_ask.id and item_id = v_line.item_id;
    if v_line.n > 0 then
      perform private.stock_move(p_venue_id, v_line.item_id, 'bar', 'arrived', v_line.n);
      update public.stock_levels set usual = v_line.n
      where item_id = v_line.item_id and place = 'bar' and usual = 0;
    end if;
  end loop;
  -- Every drink that was given needs an answer.
  if exists (select 1 from public.stock_ask_items
             where ask_id = v_ask.id and given > 0 and arrived is null) then
    raise exception 'bad_lines' using errcode = '22023';
  end if;
  update public.stock_ask_items set arrived = 0 where ask_id = v_ask.id and arrived is null;
  update public.stock_asks set arrived_by = (select auth.uid()), arrived_at = now()
  where id = v_ask.id;
  select coalesce(sum(given - arrived), 0) into v_short
  from public.stock_ask_items where ask_id = v_ask.id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id, detail)
  values (p_venue_id, (select auth.uid()), 'stock_arrived', 'stock_asks', v_ask.id::text,
          case when v_short > 0 then 'short' end);
  return v_short;
end;
$$;

-- The lists still moving first, then the last 30 that are finished.
create function private.inventory_asks(p_venue_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.sees_stock(p_venue_id, 'store') or private.sees_stock(p_venue_id, 'bar')) then
    raise exception 'This stock is for another job' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', a.id, 'place', a.place,
             'state', case when a.given_at is null then 'asked'
                           when a.arrived_at is null then 'given' else 'arrived' end,
             'asked_by', p1.full_name, 'asked_at', a.asked_at,
             'given_by', p2.full_name, 'given_at', a.given_at,
             'arrived_by', p3.full_name, 'arrived_at', a.arrived_at,
             'items', (select jsonb_agg(jsonb_build_object(
                         'item_id', i.id, 'name', i.name, 'unit', i.unit,
                         'pack_size', i.pack_size, 'pack', i.pack,
                         'asked', g.asked, 'given', g.given, 'arrived', g.arrived)
                         order by lower(i.name))
                       from public.stock_ask_items g join public.stock_items i on i.id = g.item_id
                       where g.ask_id = a.id))
           order by a.arrived_at is not null, coalesce(a.asked_at, a.given_at) desc)
    from (select * from public.stock_asks x where x.venue_id = p_venue_id
          order by x.arrived_at is not null, coalesce(x.asked_at, x.given_at) desc limit 30) a
    left join public.venue_members p1 on p1.venue_id = a.venue_id and p1.user_id = a.asked_by
    left join public.venue_members p2 on p2.venue_id = a.venue_id and p2.user_id = a.given_by
    left join public.venue_members p3 on p3.venue_id = a.venue_id and p3.user_id = a.arrived_by
  ), '[]'::jsonb);
end;
$$;

-- ===== 5. What the app calls =================================================
create function public.inventory_ask(p_venue_id uuid, p_place text, p_lines jsonb) returns uuid
language sql set search_path = ''
as $$ select private.inventory_ask(p_venue_id, p_place, p_lines) $$;
create function public.inventory_give(p_venue_id uuid, p_ask_id uuid, p_lines jsonb) returns uuid
language sql set search_path = ''
as $$ select private.inventory_give(p_venue_id, p_ask_id, p_lines) $$;
create function public.inventory_arrived(p_venue_id uuid, p_ask_id uuid, p_lines jsonb) returns integer
language sql set search_path = ''
as $$ select private.inventory_arrived(p_venue_id, p_ask_id, p_lines) $$;
create function public.inventory_asks(p_venue_id uuid) returns jsonb
language sql stable set search_path = ''
as $$ select private.inventory_asks(p_venue_id) $$;
do $$
declare f text;
begin
  foreach f in array array[
    'inventory_ask(uuid, text, jsonb)', 'inventory_give(uuid, uuid, jsonb)',
    'inventory_arrived(uuid, uuid, jsonb)', 'inventory_asks(uuid)'] loop
    execute format('revoke all on function public.%s, private.%1$s from public, anon', f);
    execute format('grant execute on function public.%s, private.%1$s to authenticated', f);
  end loop;
end $$;
