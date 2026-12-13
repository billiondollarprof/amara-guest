-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261213200200_private_helpers.sql: move is_member and has_role out of
-- reach of the web API.
--
-- What this is: a schema called private, which Supabase's web API does not
-- serve. The RLS rules still use the two helpers (Postgres keeps the link
-- when a function moves), but nobody can call them as an API action.
--
-- Why: Supabase's security advisor warned that signed in users could call
-- them directly. They only ever answered about the caller, so nothing
-- leaked, but a helper has no business being an API action. 2026-12-13.
--
-- create_venue and log_activity stay in public on purpose: the app calls
-- them, and each checks the caller inside.
--
-- Never: add private to the API's exposed schemas in Supabase settings.
-- =============================================================================
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

alter function public.is_member(uuid) set schema private;
alter function public.has_role(uuid, text[]) set schema private;

-- log_activity named public.is_member inside its body; point it at the new home.
create or replace function public.log_activity(
  p_venue_id uuid, p_action text, p_record_table text default null, p_record_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_venue_id) then
    raise exception 'Not a member of this venue' using errcode = '42501';
  end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), p_action, p_record_table, p_record_id);
end;
$$;
