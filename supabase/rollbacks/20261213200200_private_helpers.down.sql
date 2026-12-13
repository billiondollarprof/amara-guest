-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261213200200_private_helpers.sql: the helpers go back to public.
alter function private.is_member(uuid) set schema public;
alter function private.has_role(uuid, text[]) set schema public;
create or replace function public.log_activity(
  p_venue_id uuid, p_action text, p_record_table text default null, p_record_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member(p_venue_id) then
    raise exception 'Not a member of this venue' using errcode = '42501';
  end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), p_action, p_record_table, p_record_id);
end;
$$;
drop schema if exists private;
