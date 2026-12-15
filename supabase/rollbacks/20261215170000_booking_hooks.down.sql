-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261215170000_booking_hooks.sql: no booking system keys, no message
-- list, and is_member and works_desk as they were (staff only).
create or replace function private.is_member(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
  );
$$;

create or replace function private.works_desk(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role in ('owner', 'manager', 'admin') or m.admin_access or m.can_desk)
  );
$$;

drop function public.hook_key_new(uuid);
drop function public.hook_key_stop(uuid);
drop function private.hook_key_new(uuid);
drop function private.hook_key_stop(uuid);
drop table public.hook_events;
drop table public.venue_hook_keys;
