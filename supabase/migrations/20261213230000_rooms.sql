-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261213230000_rooms.sql: a venue's rooms (or, in a restaurant, screens).
--
-- What this is: one row per room. The number is what staff and guests call
-- it ("101", "Garden Suite 2"); floor and name are optional. A room is
-- never deleted, only archived, so a past stay always finds its room.
--
-- Who may do what: everybody at the venue sees its rooms; the owner and
-- managers add, rename and archive them. Every change goes in the activity
-- log, naming the room, never a guest.
--
-- Never: let one venue's staff read or change another venue's rooms; let a
-- room move to another venue.
-- =============================================================================

-- ===== 1. The table ===========================================================
create table public.rooms (
  id           uuid primary key default gen_random_uuid(),
  venue_id     uuid not null references public.venues (id) on delete cascade,
  number       text not null check (char_length(btrim(number)) between 1 and 40),
  floor        text check (floor is null or char_length(floor) <= 40),
  name         text check (name is null or char_length(name) <= 80),
  sort_order   integer not null default 0,
  archived_at  timestamptz,
  created_at   timestamptz not null default now()
);

-- Two live rooms at one venue cannot share a number ("101" and " 101 ").
create unique index rooms_number_unique
  on public.rooms (venue_id, lower(btrim(number))) where archived_at is null;
create index rooms_venue_idx on public.rooms (venue_id, sort_order, number);

-- ===== 2. Tidy, cap, and log every change =====================================
create function private.rooms_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.number := btrim(new.number);
  new.floor := nullif(btrim(new.floor), '');
  new.name := nullif(btrim(new.name), '');
  if tg_op = 'INSERT' then
    -- A hotel with more than 2,000 rooms is a script, not a hotel.
    if (select count(*) from public.rooms where venue_id = new.venue_id) >= 2000 then
      raise exception 'Too many rooms for one venue' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;

create trigger rooms_before_write
  before insert or update on public.rooms
  for each row execute function private.rooms_before_write();

create function private.rooms_after_write()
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
      when tg_op = 'INSERT' then 'room_added'
      when new.archived_at is not null and old.archived_at is null then 'room_archived'
      when new.archived_at is null and old.archived_at is not null then 'room_restored'
      else 'room_changed'
    end,
    'rooms',
    new.id::text
  );
  return null;
end;
$$;

create trigger rooms_after_write
  after insert or update on public.rooms
  for each row execute function private.rooms_after_write();

-- ===== 3. Rights ==============================================================
revoke all on public.rooms from public, anon, authenticated;
revoke all on function private.rooms_before_write() from public, anon, authenticated;
revoke all on function private.rooms_after_write() from public, anon, authenticated;

grant select on public.rooms to authenticated;
grant insert (venue_id, number, floor, name, sort_order) on public.rooms to authenticated;
grant update (number, floor, name, sort_order, archived_at) on public.rooms to authenticated;
grant select, insert, update on public.rooms to service_role;

-- ===== 4. RLS =================================================================
alter table public.rooms enable row level security;

create policy rooms_read on public.rooms
  for select to authenticated using ((select private.is_member(venue_id)));

create policy rooms_add on public.rooms
  for insert to authenticated
  with check ((select private.has_role(venue_id, array['owner', 'manager'])));

create policy rooms_change on public.rooms
  for update to authenticated
  using ((select private.has_role(venue_id, array['owner', 'manager'])))
  with check ((select private.has_role(venue_id, array['owner', 'manager'])));
