-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216130000_request_jobs.sql: every member marks any request
-- done again, and room service is no longer charged from a request.
-- Charges already added stay on their bills.

drop function public.request_served(uuid, jsonb);
drop function private.request_served(uuid, jsonb);

create or replace function private.concierge_done(p_request_id uuid)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_at    timestamptz;
begin
  select q.venue_id, q.done_at into v_venue, v_at
  from public.concierge_requests q where q.id = p_request_id
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'You cannot mark this request' using errcode = '42501';
  end if;
  -- Done already: the first time stands, so a double tap does nothing.
  if v_at is not null then
    return v_at;
  end if;
  update public.concierge_requests
  set done_at = now(), done_by = (select auth.uid())
  where id = p_request_id
  returning done_at into v_at;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'concierge_done', 'concierge_requests', p_request_id::text);
  return v_at;
end;
$$;


drop function private.may_serve(uuid, text);
drop function private.request_job(text);
