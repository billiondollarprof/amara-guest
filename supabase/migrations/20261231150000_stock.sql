-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261231150000_stock.sql: what the main store and the bar hold
-- (docs/product/INVENTORY.md stage 1).
--
--   stock_items    a drink, and how it is counted (a bottle of 28 shots)
--   stock_levels   how many of it a place holds now, and its usual level
--   stock_lines    every change: who, when, what it was, and why
--   inventory_list / inventory_receive / inventory_count / inventory_waste /
--   inventory_usual
--
-- Why: Anthony, 2026-12-14: 500 out, 450 sold, 50 left, so give 450; and the
-- owner sees the gap when a count is short. A count is kept beside what should
-- have been there, so the gap is never lost.
--
-- Never: change a number without a line; let anybody edit or delete a line
-- (nobody is granted it); save a count of a number that has moved since the
-- person saw it; show stock to staff who do not handle it.
-- Undo: supabase/rollbacks/20261231150000_stock.down.sql
-- =============================================================================

-- ===== 1. The tables =========================================================
create table public.stock_items (
  id         uuid primary key default gen_random_uuid(),
  venue_id   uuid not null references public.venues on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  kind       text not null check (kind in ('plain', 'spirit', 'wine')),
  sells      text not null check (sells in ('bottle', 'pour', 'both')),
  unit       text not null check (unit in ('bottle', 'can', 'pack', 'shot', 'glass')),
  pack_size  integer not null check (pack_size between 1 and 200),
  pack       text not null check (pack in ('bottle', 'can', 'pack')),
  bottle_ml  integer check (bottle_ml between 50 and 9999),
  pour_ml    integer check (pour_ml between 5 and 999),
  case_word  text check (case_word in ('crate', 'carton')),
  case_size  integer check (case_size between 1 and 999),
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (id, venue_id),
  check ((case_word is null) = (case_size is null)),
  -- Shots come from spirits and glasses from wine; nothing else is poured.
  check (case unit when 'shot' then kind = 'spirit' when 'glass' then kind = 'wine'
                   else pack_size = 1 and pack = unit end)
);
create unique index stock_items_name_idx on public.stock_items (venue_id, lower(name));

create table public.stock_levels (
  venue_id uuid not null references public.venues on delete cascade,
  item_id  uuid not null,
  place    text not null check (place in ('store', 'bar')),
  -- Below 0 when more was sold than the app knew of. A sale is never refused
  -- for it; the count puts it right.
  here     integer not null default 0,
  usual    integer not null default 0 check (usual between 0 and 1000000),
  primary key (item_id, place),
  foreign key (item_id, venue_id) references public.stock_items (id, venue_id) on delete cascade
);
create index stock_levels_venue_idx on public.stock_levels (venue_id, place);

create table public.stock_lines (
  id       bigint generated always as identity primary key,
  venue_id uuid not null references public.venues on delete cascade,
  item_id  uuid not null,
  place    text not null check (place in ('store', 'bar')),
  why      text not null check (why in
             ('received', 'given', 'arrived', 'sold', 'unsold', 'wasted', 'counted')),
  was      integer not null,
  change   integer not null,
  now_is   integer generated always as (was + change) stored,
  reason   text check (reason in ('broken', 'spilled', 'expired', 'other')),
  by_user  uuid references auth.users on delete set null,
  at       timestamptz not null default now(),
  -- When it was really done: earlier than at, if it waited for the network.
  done_at  timestamptz not null default private.saved_at(),
  check ((why = 'wasted') = (reason is not null)),
  foreign key (item_id, venue_id) references public.stock_items (id, venue_id) on delete cascade
);
create index stock_lines_item_idx on public.stock_lines (item_id, place, id desc);
create index stock_lines_venue_idx on public.stock_lines (venue_id, id desc);

revoke all on public.stock_items, public.stock_levels, public.stock_lines
  from public, anon, authenticated;
grant select on public.stock_items, public.stock_levels, public.stock_lines to authenticated;
alter table public.stock_items enable row level security;
alter table public.stock_levels enable row level security;
alter table public.stock_lines enable row level security;

-- ===== 2. Whose job it is ====================================================
create function private.works_stock(p_venue_id uuid, p_place text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin(p_venue_id) or coalesce(
    private.has_role(p_venue_id, array[case p_place when 'store' then 'storekeeper'
                                                    when 'bar' then 'bar' end]), false)
$$;
create function private.sees_stock(p_venue_id uuid, p_place text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.sees_all(p_venue_id) or private.works_stock(p_venue_id, p_place)
$$;

create policy stock_items_read on public.stock_items for select to authenticated
  using (private.sees_stock(venue_id, 'store') or private.sees_stock(venue_id, 'bar'));
create policy stock_levels_read on public.stock_levels for select to authenticated
  using (private.sees_stock(venue_id, place));
create policy stock_lines_read on public.stock_lines for select to authenticated
  using (private.sees_stock(venue_id, place));

-- Refuses the wrong person or place, then holds the place until this save is
-- done, so two saves at the same moment go one after the other.
create function private.stock_begin(p_venue_id uuid, p_place text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_place is null or p_place not in ('store', 'bar') then
    raise exception 'bad_place' using errcode = '22023';
  end if;
  if not private.works_stock(p_venue_id, p_place) then
    raise exception 'This stock is for another job' using errcode = '42501';
  end if;
  perform private.stock_hold(p_venue_id, p_place);
end;
$$;
create function private.stock_hold(p_venue_id uuid, p_place text)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('stock ' || p_venue_id || p_place, 0))
$$;

-- ===== 3. The only thing that changes a number ===============================
create function private.stock_move(
  p_venue_id uuid, p_item_id uuid, p_place text, p_why text, p_change integer,
  p_reason text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_was integer;
  v_id  bigint;
begin
  insert into public.stock_levels (venue_id, item_id, place) values (p_venue_id, p_item_id, p_place)
  on conflict (item_id, place) do nothing;
  select here into v_was from public.stock_levels
  where item_id = p_item_id and place = p_place and venue_id = p_venue_id for update;
  if v_was is null then
    raise exception 'bad_item' using errcode = '22023';
  end if;
  update public.stock_levels set here = v_was + p_change
  where item_id = p_item_id and place = p_place;
  insert into public.stock_lines (venue_id, item_id, place, why, was, change, reason, by_user)
  values (p_venue_id, p_item_id, p_place, p_why, v_was, p_change, p_reason, (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;

-- ===== 4. What a place holds =================================================
-- From the last count: what it started with, and each thing that moved it.
create function private.inventory_list(p_venue_id uuid, p_place text)
returns table (
  id uuid, name text, section text, kind text, sells text, unit text, pack_size integer,
  pack text, pour_ml integer, case_word text, case_size integer, here integer, usual integer,
  start integer, received integer, sold integer, wasted integer,
  gap integer, counted_by text, counted_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_place is null or p_place not in ('store', 'bar') then
    raise exception 'bad_place' using errcode = '22023';
  end if;
  if not private.sees_stock(p_venue_id, p_place) then
    raise exception 'This stock is for another job' using errcode = '42501';
  end if;
  return query
  select i.id, i.name,
         case i.kind when 'spirit' then 'Spirits' when 'wine' then 'Wine' else 'Beer and soft' end,
         i.kind, i.sells, i.unit, i.pack_size, i.pack, i.pour_ml, i.case_word, i.case_size,
         l.here, l.usual, coalesce(c.now_is, 0),
         coalesce(m.come, 0)::integer, coalesce(m.gone, 0)::integer, coalesce(m.waste, 0)::integer,
         c.change, p.full_name, c.done_at
  from public.stock_levels l
  join public.stock_items i on i.id = l.item_id
  left join lateral (
    select s.id, s.now_is, s.change, s.by_user, s.done_at from public.stock_lines s
    where s.item_id = l.item_id and s.place = l.place and s.why = 'counted'
    order by s.id desc limit 1) c on true
  left join lateral (
    select sum(s.change) filter (where s.why in ('received', 'arrived')) as come,
           -sum(s.change) filter (where s.why in ('given', 'sold', 'unsold')) as gone,
           -sum(s.change) filter (where s.why = 'wasted') as waste
    from public.stock_lines s
    where s.item_id = l.item_id and s.place = l.place and s.id > coalesce(c.id, 0)) m on true
  left join public.venue_members p on p.venue_id = l.venue_id and p.user_id = c.by_user
  where l.venue_id = p_venue_id and l.place = p_place
  order by 3, lower(i.name);
end;
$$;

-- ===== 5. What came into the store ===========================================
create function private.inventory_receive(
  p_venue_id uuid, p_item_id uuid, p_new jsonb, p_amount integer,
  p_case_word text, p_case_size integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_item public.stock_items%rowtype;
  v_name text;
begin
  perform private.stock_begin(p_venue_id, 'store');
  if p_amount is null or p_amount not between 1 and 1000000 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if (p_item_id is null) = (p_new is null or jsonb_typeof(p_new) = 'null') then
    raise exception 'bad_item' using errcode = '22023';
  end if;

  if p_item_id is not null then
    select * into v_item from public.stock_items where id = p_item_id and venue_id = p_venue_id;
    if v_item.id is null then raise exception 'bad_item' using errcode = '22023'; end if;
  else
    v_name := regexp_replace(btrim(coalesce(p_new ->> 'name', '')), '\s+', ' ', 'g');
    select * into v_item from public.stock_items
    where venue_id = p_venue_id and lower(name) = lower(v_name);
    if v_item.id is not null then
      raise exception '%', case when v_item.created_by = v_user
        and v_item.created_at > now() - interval '30 seconds'
        then 'just_received' else 'already_have' end using errcode = '23505';
    end if;
    if (select count(*) from public.stock_items where venue_id = p_venue_id) >= 1000 then
      raise exception 'too_many' using errcode = '54000';
    end if;
    begin
      insert into public.stock_items
        (venue_id, name, kind, sells, unit, pack_size, pack, bottle_ml, pour_ml, created_by)
      values (p_venue_id, v_name, p_new ->> 'kind', p_new ->> 'sells', p_new ->> 'unit',
              (p_new ->> 'pack_size')::integer, p_new ->> 'pack',
              (p_new ->> 'bottle_ml')::integer, (p_new ->> 'pour_ml')::integer, v_user)
      returning * into v_item;
    exception when check_violation or not_null_violation or invalid_text_representation
      or numeric_value_out_of_range then
      raise exception 'bad_item' using errcode = '22023';
    end;
  end if;

  -- Bottles come into the store whole.
  if p_amount % v_item.pack_size <> 0 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if exists (select 1 from public.stock_lines s
             where s.item_id = v_item.id and s.place = 'store' and s.why = 'received'
               and s.by_user = v_user and s.change = p_amount
               and s.at > now() - interval '30 seconds') then
    raise exception 'just_received' using errcode = '23505';
  end if;
  if p_case_word is not null or p_case_size is not null then
    begin
      update public.stock_items set case_word = p_case_word, case_size = p_case_size
      where id = v_item.id;
    exception when check_violation then
      raise exception 'bad_case' using errcode = '22023';
    end;
  end if;
  perform private.stock_move(p_venue_id, v_item.id, 'store', 'received', p_amount);
  -- The first delivery is the first guess at the usual level; admin changes it.
  update public.stock_levels set usual = p_amount
  where item_id = v_item.id and place = 'store' and usual = 0;
  return v_item.id;
end;
$$;

-- ===== 6. A count, and waste =================================================
-- p_lines: [{item_id, seen, counted}]. seen is the number the person was shown.
-- A count that waited for the network (save_once) is judged by what should have
-- been there when it was made: what was sold after it is not a gap.
-- Answers how many were not what they should have been.
create function private.inventory_count(p_venue_id uuid, p_place text, p_lines jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line record;
  v_here integer;
  v_then integer;
  v_gaps integer := 0;
begin
  perform private.stock_begin(p_venue_id, p_place);
  for v_line in select * from private.stock_ask_lines(p_lines, 'counted', 0) loop
    select here into v_here from public.stock_levels
    where item_id = v_line.item_id and place = p_place and venue_id = p_venue_id;
    if v_here is null then raise exception 'bad_item' using errcode = '22023'; end if;
    select v_here - coalesce(sum(s.change), 0) into v_then from public.stock_lines s
    where s.item_id = v_line.item_id and s.place = p_place and s.done_at > private.saved_at();
    -- Something was sold or came in while they counted, or it was counted
    -- again since. What is exactly right needs no second look.
    if (v_line.seen is distinct from v_then and v_line.n <> v_then)
       or exists (select 1 from public.stock_lines s
                  where s.item_id = v_line.item_id and s.place = p_place
                    and s.why = 'counted' and s.done_at > private.saved_at()) then
      raise exception 'moved' using errcode = '40001';
    end if;
    perform private.stock_move(p_venue_id, v_line.item_id, p_place, 'counted', v_line.n - v_then);
    if v_line.n <> v_then then v_gaps := v_gaps + 1; end if;
  end loop;
  insert into public.activity_log (venue_id, actor_id, action, detail)
  values (p_venue_id, (select auth.uid()), 'stock_counted', p_place);
  return v_gaps;
end;
$$;

-- Reads [{item_id, <key>, seen}] and refuses anything that is not that: no
-- lines, over 300, the same item twice, or a number that is not a whole one.
create function private.stock_ask_lines(p_lines jsonb, p_key text, p_least integer)
returns table (item_id uuid, n integer, seen integer)
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'bad_lines' using errcode = '22023';
  end if;
  -- CASE, so a word is never read as a number before it is checked.
  if jsonb_array_length(p_lines) not between 1 and 300
     or exists (select 1 from jsonb_array_elements(p_lines) e where case
          when jsonb_typeof(e) <> 'object' then true
          when coalesce(e ->> p_key, '') !~ '^[0-9]{1,6}$' then true
          when (e ->> p_key)::integer < p_least then true
          when coalesce(e ->> 'seen', '0') !~ '^-?[0-9]{1,9}$' then true
          else coalesce(e ->> 'item_id', '')
               !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' end)
     or (select count(distinct e ->> 'item_id') from jsonb_array_elements(p_lines) e)
        <> jsonb_array_length(p_lines) then
    raise exception 'bad_lines' using errcode = '22023';
  end if;
  return query select (e ->> 'item_id')::uuid, (e ->> p_key)::integer, (e ->> 'seen')::integer
               from jsonb_array_elements(p_lines) e;
end;
$$;

create function private.inventory_waste(
  p_venue_id uuid, p_place text, p_item_id uuid, p_amount integer, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_here integer;
begin
  perform private.stock_begin(p_venue_id, p_place);
  if p_reason is null or p_reason not in ('broken', 'spilled', 'expired', 'other') then
    raise exception 'bad_reason' using errcode = '22023';
  end if;
  select here into v_here from public.stock_levels
  where item_id = p_item_id and place = p_place and venue_id = p_venue_id;
  if v_here is null then raise exception 'bad_item' using errcode = '22023'; end if;
  if p_amount is null or p_amount < 1 then raise exception 'bad_amount' using errcode = '22023'; end if;
  if exists (select 1 from public.stock_lines s
             where s.item_id = p_item_id and s.place = p_place and s.why = 'wasted'
               and s.by_user = (select auth.uid()) and s.change = -p_amount
               and s.at > now() - interval '30 seconds') then
    raise exception 'just_wasted' using errcode = '23505';
  end if;
  if p_amount > v_here then raise exception 'not_enough' using errcode = '22023'; end if;
  perform private.stock_move(p_venue_id, p_item_id, p_place, 'wasted', -p_amount, p_reason);
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id, detail)
  values (p_venue_id, (select auth.uid()), 'stock_wasted', 'stock_items', p_item_id::text, p_reason);
end;
$$;

-- ===== 7. The usual level, by admin ==========================================
create function private.inventory_usual(
  p_venue_id uuid, p_place text, p_item_id uuid, p_usual integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only admin access can do this' using errcode = '42501';
  end if;
  if p_usual is null or p_usual not between 0 and 1000000 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  update public.stock_levels set usual = p_usual
  where venue_id = p_venue_id and item_id = p_item_id and place = p_place;
  if not found then raise exception 'bad_item' using errcode = '22023'; end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'stock_usual', 'stock_items', p_item_id::text);
end;
$$;

-- ===== 8. What the app calls =================================================
create function public.inventory_list(p_venue_id uuid, p_place text)
returns table (
  id uuid, name text, section text, kind text, sells text, unit text, pack_size integer,
  pack text, pour_ml integer, case_word text, case_size integer, here integer, usual integer,
  start integer, received integer, sold integer, wasted integer,
  gap integer, counted_by text, counted_at timestamptz)
language sql stable set search_path = ''
as $$ select * from private.inventory_list(p_venue_id, p_place) $$;
create function public.inventory_receive(
  p_venue_id uuid, p_item_id uuid, p_new jsonb, p_amount integer,
  p_case_word text, p_case_size integer) returns uuid
language sql set search_path = ''
as $$ select private.inventory_receive(p_venue_id, p_item_id, p_new, p_amount, p_case_word, p_case_size) $$;
create function public.inventory_count(p_venue_id uuid, p_place text, p_lines jsonb) returns integer
language sql set search_path = ''
as $$ select private.inventory_count(p_venue_id, p_place, p_lines) $$;
create function public.inventory_waste(
  p_venue_id uuid, p_place text, p_item_id uuid, p_amount integer, p_reason text) returns void
language sql set search_path = ''
as $$ select private.inventory_waste(p_venue_id, p_place, p_item_id, p_amount, p_reason) $$;
create function public.inventory_usual(
  p_venue_id uuid, p_place text, p_item_id uuid, p_usual integer) returns void
language sql set search_path = ''
as $$ select private.inventory_usual(p_venue_id, p_place, p_item_id, p_usual) $$;

-- The four that only other functions call are given to nobody.
revoke all on function private.stock_begin(uuid, text), private.stock_hold(uuid, text),
  private.stock_move(uuid, uuid, text, text, integer, text),
  private.stock_ask_lines(jsonb, text, integer)
  from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'inventory_list(uuid, text)', 'inventory_receive(uuid, uuid, jsonb, integer, text, integer)',
    'inventory_count(uuid, text, jsonb)', 'inventory_waste(uuid, text, uuid, integer, text)',
    'inventory_usual(uuid, text, uuid, integer)'] loop
    execute format('revoke all on function public.%s, private.%1$s from public, anon', f);
    execute format('grant execute on function public.%s, private.%1$s to authenticated', f);
  end loop;
end $$;
revoke all on function private.works_stock(uuid, text), private.sees_stock(uuid, text) from public, anon;
grant execute on function private.works_stock(uuid, text), private.sees_stock(uuid, text) to authenticated;
