-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214210000_removed_expire.sql: what is removed can be put back for 30
-- days; after that it goes.
--
--   activity_log.amount_minor    the amount, on payment lines, so the log
--                                still shows what a deleted payment was
--   private.too_late_to_put_back refuses Put back after 30 days
--   private.purge_removed        run every night: deletes payments and
--                                dishes removed over 30 days ago, and rooms
--                                and room types nothing else points at
--
-- Why: Anthony, 2026-12-14 (request 34): "things in the removed list ...
-- disappear after 30 days, except they are put back into the system before
-- the 30 days expiry period", and "keep the log, especially for payments".
--
-- Never: delete a room a past stay or a TV points at, or a room type a
-- room uses (a guest's history would break: those stay, but can no longer
-- be put back); delete an activity log line; delete anything removed less
-- than 30 days ago.
-- =============================================================================

-- ===== 1. Payment lines in the log carry the amount ===========================
alter table public.activity_log
  add column amount_minor bigint check (amount_minor is null or amount_minor between 0 and 100000000000);

-- ===== 2. Put back only within 30 days ========================================
create function private.too_late_to_put_back()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.archived_at is not null and new.archived_at is null
     and old.archived_at < now() - interval '30 days' then
    raise exception 'too_late_to_put_back' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger rooms_too_late before update of archived_at on public.rooms
  for each row execute function private.too_late_to_put_back();
create trigger dishes_too_late before update of archived_at on public.dishes
  for each row execute function private.too_late_to_put_back();
create trigger room_types_too_late before update of archived_at on public.room_types
  for each row execute function private.too_late_to_put_back();
create trigger payments_too_late before update of archived_at on public.payments
  for each row execute function private.too_late_to_put_back();

-- ===== 3. The nightly clean up ================================================
create function private.purge_removed()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before timestamptz := now() - interval '30 days';
begin
  -- Payments: one log line each, with the amount, then the row goes.
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id, amount_minor)
  select venue_id, null, 'payment_deleted', 'payments', id::text, amount_minor
  from public.payments where archived_at < v_before;
  delete from public.payments where archived_at < v_before;

  -- Dishes: nothing points at a dish.
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  select venue_id, null, 'dish_deleted', 'dishes', id::text
  from public.dishes where archived_at < v_before;
  delete from public.dishes where archived_at < v_before;

  -- Rooms no stay and no TV has ever pointed at.
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  select r.venue_id, null, 'room_deleted', 'rooms', r.id::text
  from public.rooms r
  where r.archived_at < v_before
    and not exists (select 1 from public.stays s where s.room_id = r.id)
    and not exists (select 1 from private.tv_devices t where t.room_id = r.id);
  delete from public.rooms r
  where r.archived_at < v_before
    and not exists (select 1 from public.stays s where s.room_id = r.id)
    and not exists (select 1 from private.tv_devices t where t.room_id = r.id);

  -- Room types no room uses (after the rooms above have gone).
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  select t.venue_id, null, 'room_type_deleted', 'room_types', t.id::text
  from public.room_types t
  where t.archived_at < v_before
    and not exists (select 1 from public.rooms r where r.room_type_id = t.id);
  delete from public.room_types t
  where t.archived_at < v_before
    and not exists (select 1 from public.rooms r where r.room_type_id = t.id);
end;
$$;

revoke all on function private.too_late_to_put_back() from public, anon, authenticated;
revoke all on function private.purge_removed() from public, anon, authenticated;
grant execute on function private.purge_removed() to service_role;

-- ===== 4. Every night at 03:10 Lagos time (02:10 UTC), where the database
-- has its scheduler (pg_cron). The local test database has none: the tests
-- call purge_removed directly.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('amara-purge-removed', '10 2 * * *', 'select private.purge_removed()');
  end if;
end $$;
