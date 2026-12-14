-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214070000_restaurants.sql: a restaurant's menu, how often its TVs
-- thank the room, and what a TV shows (BUILD.md Phase 2R).
--
--   dishes                       the menu: section, name, price, a short
--                                note, sold out or not, in order
--   venues.thank_you_minutes     how often the TV shows the thank-you with
--                                the QR code: every 60 minutes unless the
--                                owner or a manager changes it (15 to 720)
--   venues.currency              the menu's currency, NGN unless changed
--   tv_show                      (Worker only) what a paired TV shows: its
--                                venue's kind, the thank-you interval, and
--                                for a restaurant, the dishes
--
-- Why: Anthony, 2026-12-14: a restaurant "uploads the kind of cuisines they
-- have, make adjustments, put pricing", the TV shows them in turn and asks
-- for opinions "once in one hour", as a setting. A restaurant's screens are
-- rows in rooms (a room is a place where a TV hangs), so pairing works as
-- it does for hotels.
--
-- Never: let one venue see or change another's dishes; let a dish move to
-- another venue; delete a dish (it is archived, so history stays whole);
-- give a TV anything but its own venue's menu.
-- =============================================================================

-- ===== 1. The venue's two new settings =======================================
alter table public.venues
  add column thank_you_minutes integer not null default 60
    check (thank_you_minutes between 15 and 720),
  add column currency text not null default 'NGN' check (currency ~ '^[A-Z]{3}$');

grant update (thank_you_minutes, currency) on public.venues to authenticated;

-- ===== 2. dishes ==============================================================
create table public.dishes (
  id           uuid primary key default gen_random_uuid(),
  venue_id     uuid not null references public.venues (id) on delete cascade,
  section      text not null check (char_length(btrim(section)) between 1 and 40),
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  -- In the smallest unit (kobo for naira), so no rounding ever. Null means
  -- no price shown ("ask us").
  price_minor  bigint check (price_minor is null or price_minor between 0 and 100000000000),
  note         text check (note is null or char_length(note) <= 240),
  sold_out     boolean not null default false,
  sort_order   integer not null default 0,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index dishes_venue_idx on public.dishes (venue_id, section, sort_order) where archived_at is null;

-- ===== 3. Tidy, cap, and log every change =====================================
create function private.dishes_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.section := regexp_replace(btrim(new.section), '\s+', ' ', 'g');
  new.name := regexp_replace(btrim(new.name), '\s+', ' ', 'g');
  new.note := nullif(btrim(new.note), '');
  new.updated_at := now();
  if tg_op = 'INSERT' then
    -- A menu with more than 500 dishes is a script, not a menu.
    if (select count(*) from public.dishes where venue_id = new.venue_id) >= 500 then
      raise exception 'Too many dishes for one venue' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;

create trigger dishes_before_write
  before insert or update on public.dishes
  for each row execute function private.dishes_before_write();

create function private.dishes_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (
    new.venue_id,
    (select auth.uid()),
    case
      when tg_op = 'INSERT' then 'dish_added'
      when new.archived_at is not null and old.archived_at is null then 'dish_removed'
      when new.archived_at is null and old.archived_at is not null then 'dish_restored'
      else 'dish_changed'
    end,
    'dishes',
    new.id::text
  );
  return null;
end;
$$;

create trigger dishes_after_write
  after insert or update on public.dishes
  for each row execute function private.dishes_after_write();

-- ===== 4. Rights: venue_id can be set once and never changed ==================
revoke all on public.dishes from public, anon, authenticated;
revoke all on function private.dishes_before_write() from public, anon, authenticated;
revoke all on function private.dishes_after_write() from public, anon, authenticated;

grant select on public.dishes to authenticated;
grant insert (venue_id, section, name, price_minor, note, sold_out, sort_order)
  on public.dishes to authenticated;
grant update (section, name, price_minor, note, sold_out, sort_order, archived_at)
  on public.dishes to authenticated;
grant select, insert, update on public.dishes to service_role;

alter table public.dishes enable row level security;

create policy dishes_read on public.dishes
  for select to authenticated using ((select private.is_member(venue_id)));

-- Changes are for the owner and managers only, as for rooms.
create policy dishes_add on public.dishes
  for insert to authenticated
  with check ((select private.has_role(venue_id, array['owner', 'manager'])));

create policy dishes_change on public.dishes
  for update to authenticated
  using ((select private.has_role(venue_id, array['owner', 'manager'])))
  with check ((select private.has_role(venue_id, array['owner', 'manager'])));

-- ===== 5. What a paired TV shows ==============================================
-- One answer for the TV's whole loop: the venue's kind and its thank-you
-- interval, and for a restaurant the dishes on the menu (not removed), in
-- order. Sold out dishes are left off the screen. Nothing for an unknown or
-- unpaired TV.
create function private.tv_show(p_token_hash text)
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
  where t.token_hash = p_token_hash and t.room_id is not null
$$;

create function public.tv_show(p_token_hash text) returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.tv_show(p_token_hash) $$;

revoke all on function private.tv_show(text) from public, anon, authenticated;
revoke all on function public.tv_show(text) from public, anon, authenticated;
grant execute on function private.tv_show(text), public.tv_show(text) to service_role;
