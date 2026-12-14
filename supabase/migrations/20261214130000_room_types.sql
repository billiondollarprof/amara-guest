-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214130000_room_types.sql: room types, one price a night each, and
-- which type every room is.
--
--   room_types          a venue's kinds of room (Standard, Executive,
--                       Suite...), each with one price a night in the
--                       smallest unit of the venue's currency (kobo)
--   rooms.room_type_id  which type a room is; only a type of the same venue
--
-- Why: Anthony, 2026-12-14: "every room has a price ... It's one price per
-- type of room", set by admin access only (owner, manager, supervisor),
-- never front desk. The price is what a stay owes per night, for the
-- payments that come next. Later a booking or the hotel's own system may
-- send the price instead; source says where a price came from.
--
-- Never: let one venue see or change another's types; give a room another
-- venue's type; let front desk set a price; delete a type (it is archived,
-- so a past stay still knows what it cost).
-- =============================================================================

-- ===== 1. room_types ==========================================================
create table public.room_types (
  id           uuid primary key default gen_random_uuid(),
  venue_id     uuid not null references public.venues (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 40),
  -- A night's price in the smallest unit (kobo), so no rounding ever. Null
  -- means not priced yet.
  price_minor  bigint check (price_minor is null or price_minor between 0 and 100000000000),
  -- Where the price came from: typed by staff today; a booking or the
  -- hotel's own system later.
  source       text not null default 'staff' check (source in ('staff', 'booking', 'api')),
  sort_order   integer not null default 0,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Lets rooms point at (id, venue_id), so a room's type is always its own venue's.
  unique (id, venue_id)
);
-- Two live types at one venue cannot share a name ("Suite" and " suite ").
create unique index room_types_name_unique
  on public.room_types (venue_id, lower(name)) where archived_at is null;

-- ===== 2. Tidy, cap, and log every change =====================================
create function private.room_types_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.name := regexp_replace(btrim(new.name), '\s+', ' ', 'g');
  new.updated_at := now();
  if tg_op = 'INSERT' then
    -- More than 50 kinds of room is a script, not a hotel.
    if (select count(*) from public.room_types where venue_id = new.venue_id) >= 50 then
      raise exception 'Too many room types for one venue' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;

create trigger room_types_before_write
  before insert or update on public.room_types
  for each row execute function private.room_types_before_write();

create function private.room_types_after_write()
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
      when tg_op = 'INSERT' then 'room_type_added'
      when new.archived_at is not null and old.archived_at is null then 'room_type_removed'
      when new.archived_at is null and old.archived_at is not null then 'room_type_restored'
      when new.price_minor is distinct from old.price_minor then 'room_price_changed'
      else 'room_type_changed'
    end,
    'room_types',
    new.id::text
  );
  return null;
end;
$$;

create trigger room_types_after_write
  after insert or update on public.room_types
  for each row execute function private.room_types_after_write();

-- ===== 3. Which type each room is =============================================
alter table public.rooms add column room_type_id uuid;
alter table public.rooms
  add constraint rooms_room_type_same_venue
  foreign key (room_type_id, venue_id) references public.room_types (id, venue_id);
create index rooms_room_type_idx on public.rooms (room_type_id) where room_type_id is not null;

grant insert (room_type_id) on public.rooms to authenticated;
grant update (room_type_id) on public.rooms to authenticated;

-- ===== 4. Rights: venue_id is set once and never changed ======================
revoke all on public.room_types from public, anon, authenticated;
revoke all on function private.room_types_before_write() from public, anon, authenticated;
revoke all on function private.room_types_after_write() from public, anon, authenticated;

grant select on public.room_types to authenticated;
grant insert (venue_id, name, price_minor, sort_order) on public.room_types to authenticated;
grant update (name, price_minor, sort_order, archived_at) on public.room_types to authenticated;
grant select, insert, update on public.room_types to service_role;

alter table public.room_types enable row level security;

create policy room_types_read on public.room_types
  for select to authenticated using ((select private.is_member(venue_id)));

-- Prices are set by admin access only (owner, manager, supervisor).
create policy room_types_add on public.room_types
  for insert to authenticated
  with check ((select private.is_admin(venue_id)));

create policy room_types_change on public.room_types
  for update to authenticated
  using ((select private.is_admin(venue_id)))
  with check ((select private.is_admin(venue_id)));
