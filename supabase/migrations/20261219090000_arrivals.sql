-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261219090000_arrivals.sql: the arrivals chart on Home (OPEN 66).
--
-- What: how many guests checked in, slot by slot, for one period, and for
-- the period before it, slot for slot, so Home can draw the trend and say
-- how it compares:
--   day    24 hours of today, and yesterday's;
--   week   the last 7 days, and the 7 before;
--   month  the last 30 days, and the 30 before;
--   year   the last 12 months, and the 12 before.
-- Slots are the venue's own clock (venues.timezone), never the server's.
--
-- Why: Anthony, 2026-12-18 (docs/product/HOME-SCREEN.md): "a high quality
-- area chart, like Rhema's, showing the people who came today, this week,
-- this month and this year, as a trend." Studied: Rhema's patients_seen
-- and app/_home/SeenChart.tsx. Counting here, not on the screen, so a year
-- of a busy hotel is 24 numbers on the wire, not thousands of stays.
--
-- Never: return a name, a room or anything but counts; answer anybody who
-- may not see guests (private.sees_guests), or about another venue.
-- =============================================================================

-- ===== 1. Fast counting by venue and time =====================================
create index stays_venue_checked_in_idx on public.stays (venue_id, checked_in_at);

-- ===== 2. The counts ==========================================================
create function private.guest_arrivals(p_venue_id uuid, p_period text)
returns table (starts timestamp, arrivals integer, earlier boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_now timestamp;
  v_unit text;
  v_step interval;
  v_count integer;
  v_first timestamp;
begin
  if not private.sees_guests(p_venue_id) then
    raise exception 'Only those who see guests see arrivals' using errcode = '42501';
  end if;
  select v.timezone into v_tz from public.venues v where v.id = p_venue_id;
  v_now := now() at time zone v_tz;

  case p_period
    when 'day' then
      v_unit := 'hour';  v_step := interval '1 hour';  v_count := 24;
      v_first := date_trunc('day', v_now);
    when 'week' then
      v_unit := 'day';   v_step := interval '1 day';   v_count := 7;
      v_first := date_trunc('day', v_now) - interval '6 days';
    when 'month' then
      v_unit := 'day';   v_step := interval '1 day';   v_count := 30;
      v_first := date_trunc('day', v_now) - interval '29 days';
    when 'year' then
      v_unit := 'month'; v_step := interval '1 month'; v_count := 12;
      v_first := date_trunc('month', v_now) - interval '11 months';
    else
      raise exception 'bad_period' using errcode = '22023';
  end case;

  return query
  with slots as (
    select gs as slot_start, false as before
    from generate_series(v_first, v_first + (v_count - 1) * v_step, v_step) gs
    union all
    select gs, true
    from generate_series(v_first - v_count * v_step, v_first - v_step, v_step) gs
  ),
  came as (
    select date_trunc(v_unit, s.checked_in_at at time zone v_tz) as slot_start, count(*)::integer as n
    from public.stays s
    where s.venue_id = p_venue_id
      and s.checked_in_at >= (v_first - v_count * v_step) at time zone v_tz
      and s.checked_in_at < (v_first + v_count * v_step) at time zone v_tz
    group by 1
  )
  select sl.slot_start, coalesce(c.n, 0), sl.before
  from slots sl
  left join came c on c.slot_start = sl.slot_start
  order by sl.before desc, sl.slot_start;
end;
$$;

-- ===== 3. The public door =====================================================
create function public.guest_arrivals(p_venue_id uuid, p_period text)
returns table (starts timestamp, arrivals integer, earlier boolean)
language sql security invoker set search_path = ''
as $$ select * from private.guest_arrivals(p_venue_id, p_period); $$;

-- ===== 4. Rights ==============================================================
revoke all on function private.guest_arrivals(uuid, text) from public, anon, authenticated;
revoke all on function public.guest_arrivals(uuid, text) from public, anon;
grant execute on function private.guest_arrivals(uuid, text) to authenticated, service_role;
grant execute on function public.guest_arrivals(uuid, text) to authenticated, service_role;
