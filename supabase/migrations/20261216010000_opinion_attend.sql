-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216010000_opinion_attend.sql: staff mark a Private Opinion as handled
-- (BUILD 4.1b).
--
--   opinions.attended_at, attended_by   when it was handled, and by whom
--   opinion_attend(opinion)             mark it handled, once (the work is
--                                       in private, as every definer is)
--
-- Why: Amara's inbox, studied (rule 3A): an unhappy guest's feedback that
-- nobody has dealt with floats to the top until someone marks it resolved,
-- so a manager sees what needs attention first. The staff screen of
-- Private Opinions does the same.
--
-- Who: admin access or front desk (private.works_desk), at their own venue.
-- A plain supervisor sees and changes nothing; kitchen, bar, storekeeper
-- and housekeeping never see opinions at all.
--
-- Never: change the guest's mood or note; let staff write to opinions
-- directly; handle an opinion of another venue; undo by writing over the
-- first time it was handled.
-- =============================================================================

alter table public.opinions
  add column attended_at timestamptz,
  add column attended_by uuid references auth.users (id) on delete set null;

create function private.opinion_attend(p_opinion_id uuid) returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_venue uuid;
  v_at    timestamptz;
begin
  select o.venue_id, o.attended_at into v_venue, v_at
  from public.opinions o where o.id = p_opinion_id
  for update;
  if v_venue is null or not private.works_desk(v_venue) then
    raise exception 'You cannot mark this opinion' using errcode = '42501';
  end if;
  -- Handled already: the first time stands, so a double tap does nothing.
  if v_at is not null then
    return v_at;
  end if;
  update public.opinions
  set attended_at = now(), attended_by = (select auth.uid())
  where id = p_opinion_id
  returning attended_at into v_at;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'opinion_attended', 'opinions', p_opinion_id::text);
  return v_at;
end;
$$;

create function public.opinion_attend(p_opinion_id uuid) returns timestamptz
language sql volatile security invoker set search_path = ''
as $$ select private.opinion_attend(p_opinion_id); $$;

revoke all on function private.opinion_attend(uuid), public.opinion_attend(uuid)
  from public, anon;
grant execute on function private.opinion_attend(uuid), public.opinion_attend(uuid)
  to authenticated;
