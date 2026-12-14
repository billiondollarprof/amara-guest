-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214210000_removed_expire.sql: no nightly clean up, Put back
-- at any age, and the log loses the amounts. Rows already deleted stay
-- deleted. pg_cron itself is left on.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('amara-purge-removed');
  end if;
end $$;
drop function private.purge_removed();
drop trigger rooms_too_late on public.rooms;
drop trigger dishes_too_late on public.dishes;
drop trigger room_types_too_late on public.room_types;
drop trigger payments_too_late on public.payments;
drop function private.too_late_to_put_back();
alter table public.activity_log drop column amount_minor;
