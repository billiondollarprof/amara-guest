-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216090000_takings.sql: the shift takings (OPEN 52, item 2b).
--
-- What: the money each person took, for a period: the total, then cash, POS,
-- transfer and card, then room and extras, then each payment. "This shift"
-- starts when the person last signed in with the email code (unlocking with
-- the PIN does not change it), as Rhema's History does.
--
-- Why: Anthony, 2026-12-16: "History: what each front desk collected this
-- shift, for the handover." Studied: Rhema's history_summaries migration
-- (money_summary, my_shift_start) and app/history.
--
-- Rules:
--   - Only those who take payments (works_desk) ask. Front desk only ever
--     gets their own; admin access gets everybody, or one person.
--   - Removed payments do not count.
--   - The database does the sums; the screen only shows them.
--
-- Never: let one venue read another's money, or let front desk read
-- somebody else's takings.
-- =============================================================================

-- ===== 1. A sensible period ===================================================
create function private.check_period(p_from timestamptz, p_to timestamptz)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '400 days' then
    raise exception 'bad_period' using errcode = '22023';
  end if;
end;
$$;

-- ===== 2. The takings =========================================================
create function private.takings(p_venue_id uuid, p_from timestamptz, p_to timestamptz,
                                p_staff uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_only uuid;
  v_answer jsonb;
begin
  if not private.works_desk(p_venue_id) then
    raise exception 'Only those who take payments see takings' using errcode = '42501';
  end if;
  perform private.check_period(p_from, p_to);
  -- Front desk: their own, whatever they ask for. Admin: everybody or one.
  v_only := case when private.is_admin(p_venue_id) then p_staff else (select auth.uid()) end;

  with paid as (
    select p.id, p.taken_at, p.amount_minor, p.method, p.purpose,
           r.number as room, g.name as guest,
           coalesce(m.full_name, 'Someone on the team') as taken_by
    from public.payments p
    join public.stays s on s.id = p.stay_id and s.venue_id = p.venue_id
    join public.guests g on g.id = s.guest_id
    join public.rooms r on r.id = s.room_id
    left join public.venue_members m on m.venue_id = p.venue_id and m.user_id = p.taken_by
    where p.venue_id = p_venue_id
      and p.archived_at is null
      and p.taken_at >= p_from and p.taken_at < p_to
      and (v_only is null or p.taken_by = v_only)
  )
  select jsonb_build_object(
    'total', coalesce((select sum(amount_minor) from paid), 0),
    'count', (select count(*) from paid),
    'by_method', coalesce((
      select jsonb_agg(jsonb_build_object('key', method, 'count', n, 'amount', total) order by method)
      from (select method, count(*) as n, sum(amount_minor) as total from paid group by method) x
    ), '[]'::jsonb),
    'by_purpose', coalesce((
      select jsonb_agg(jsonb_build_object('key', purpose, 'count', n, 'amount', total) order by purpose desc)
      from (select purpose, count(*) as n, sum(amount_minor) as total from paid group by purpose) x
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'at', taken_at, 'room', room, 'guest', guest, 'method', method,
        'purpose', purpose, 'amount', amount_minor, 'taken_by', taken_by
      ) order by taken_at desc)
      from (select * from paid order by taken_at desc limit 500) latest
    ), '[]'::jsonb)
  ) into v_answer;
  return v_answer;
end;
$$;

-- ===== 3. Who takes payments, for admin's "Taken by" =========================
create function private.takings_people(p_venue_id uuid)
returns table (user_id uuid, full_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only admin access sees everybody''s takings' using errcode = '42501';
  end if;
  return query
  select m.user_id, coalesce(m.full_name, 'Someone on the team')
  from public.venue_members m
  where m.venue_id = p_venue_id
    and (m.removed_at is null
         or exists (select 1 from public.payments p
                    where p.venue_id = p_venue_id and p.taken_by = m.user_id))
    and (m.role in ('owner', 'manager', 'admin') or m.admin_access or m.can_desk)
  order by 2;
end;
$$;

-- ===== 4. Public doors ========================================================
create function public.takings(p_venue_id uuid, p_from timestamptz, p_to timestamptz,
                               p_staff uuid default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.takings(p_venue_id, p_from, p_to, p_staff); $$;

create function public.takings_people(p_venue_id uuid)
returns table (user_id uuid, full_name text)
language sql security invoker set search_path = ''
as $$ select * from private.takings_people(p_venue_id); $$;

create function public.my_shift_start()
returns timestamptz language sql security invoker set search_path = ''
as $$ select private.signed_in_at(); $$;

-- ===== 5. Rights ==============================================================
revoke all on function private.check_period(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function private.takings(uuid, timestamptz, timestamptz, uuid) from public, anon, authenticated;
revoke all on function private.takings_people(uuid) from public, anon, authenticated;
revoke all on function public.takings(uuid, timestamptz, timestamptz, uuid) from public, anon;
revoke all on function public.takings_people(uuid) from public, anon;
revoke all on function public.my_shift_start() from public, anon;
grant execute on function private.check_period(timestamptz, timestamptz) to authenticated, service_role;
grant execute on function private.takings(uuid, timestamptz, timestamptz, uuid) to authenticated, service_role;
grant execute on function private.takings_people(uuid) to authenticated, service_role;
grant execute on function public.takings(uuid, timestamptz, timestamptz, uuid) to authenticated, service_role;
grant execute on function public.takings_people(uuid) to authenticated, service_role;
grant execute on function public.my_shift_start() to authenticated, service_role;
