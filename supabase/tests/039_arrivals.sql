-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 039_arrivals.sql: the arrivals chart on Home (20261219090000). The right
-- number of slots for each period; each check in counted once, in the slot
-- of the venue's own clock, this period or the one before; nothing from
-- another venue; only those who see guests may ask; a bad period refused.
-- Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000039a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000039a2', 'kitchen-a@test.amara'),
  ('00000000-0000-0000-0000-0000000039b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000039a1"}';
select set_config('test.a', public.create_venue('Hotel Arrivals A')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000039b1"}';
select set_config('test.b', public.create_venue('Hotel Arrivals B')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000039a2', 'kitchen');
-- Hotel A keeps a clock 14 hours ahead of the server, so a slot taken from
-- the server's clock would land on the wrong hour, or the wrong day.
-- Hotel B keeps one 10 hours behind. The two clocks are exactly 24 hours
-- apart, so their days must always start a whole day apart, at any hour the
-- test runs.
update public.venues set timezone = 'Pacific/Kiritimati' where id = current_setting('test.a')::uuid;
update public.venues set timezone = 'Pacific/Honolulu' where id = current_setting('test.b')::uuid;

-- Rooms and guests. Check ins in hotel A: 2 now, 1 at the same time
-- yesterday, 1 three days ago, 1 forty days ago, 1 four hundred days ago.
-- One in hotel B now, which hotel A must never count.
insert into public.rooms (venue_id, number)
select v, n from unnest(array[current_setting('test.a')::uuid, current_setting('test.b')::uuid]) v,
     unnest(array['1', '2', '3', '4', '5', '6']) n;
insert into public.guests (venue_id, name)
select current_setting('test.a')::uuid, 'Guest ' || n from generate_series(1, 6) n
union all select current_setting('test.b')::uuid, 'Guest B';
insert into public.stays (venue_id, guest_id, room_id, visit_number, checked_in_at, checked_out_at)
select g.venue_id, g.id, r.id, 1, now() - x.ago,
       case when x.ago > interval '0' then now() - x.ago + interval '1 hour' end
from (values ('Guest 1', '1', interval '0'), ('Guest 2', '2', interval '0'),
             ('Guest 3', '3', interval '1 day'), ('Guest 4', '4', interval '3 days'),
             ('Guest 5', '5', interval '40 days'), ('Guest 6', '6', interval '400 days'),
             ('Guest B', '1', interval '0')) x(who, room, ago)
join public.guests g on g.name = x.who
  and g.venue_id in (current_setting('test.a')::uuid, current_setting('test.b')::uuid)
join public.rooms r on r.venue_id = g.venue_id and r.number = x.room;

create function pg_temp.as_who(u text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u)::text, true) $$;
grant execute on function pg_temp.as_who(text) to authenticated;
create temp table seen (period text, starts timestamp, arrivals integer, earlier boolean);
grant insert, select on seen to authenticated;

-- ===== 1. The owner gets every period, slot for slot ===========================
set local role authenticated;
select pg_temp.as_who('00000000-0000-0000-0000-0000000039a1');
insert into seen select p, a.* from unnest(array['day', 'week', 'month', 'year']) p,
  lateral public.guest_arrivals(current_setting('test.a')::uuid, p) a;
reset role;

do $$
declare
  v_local timestamp := now() at time zone 'Pacific/Kiritimati';
begin
  if (select string_agg(period || '=' || n, ',' order by period) from
      (select period, count(*) n from seen group by period) x)
     <> 'day=48,month=60,week=14,year=24' then
    raise exception 'FAIL 1: wrong number of slots';
  end if;
  -- Today: the 2 now, in this hour of the venue's clock; yesterday's 1, in
  -- the same hour of the day before.
  if (select arrivals from seen where period = 'day' and not earlier
      and starts = date_trunc('hour', v_local)) <> 2 then
    raise exception 'FAIL 2: today''s check ins are not in this hour of the venue''s clock';
  end if;
  if (select arrivals from seen where period = 'day' and earlier
      and starts = date_trunc('hour', v_local) - interval '1 day') <> 1 then
    raise exception 'FAIL 2: yesterday''s check in is not set against today';
  end if;
  if (select sum(arrivals) from seen where period = 'day' and not earlier) <> 2 then
    raise exception 'FAIL 2: today counts what it should not';
  end if;
  -- Week: 4 this week (2 now, yesterday, 3 days ago), none the week before.
  if (select sum(arrivals) from seen where period = 'week' and not earlier) <> 4
     or (select sum(arrivals) from seen where period = 'week' and earlier) <> 0 then
    raise exception 'FAIL 3: the week''s counts are wrong';
  end if;
  -- Month: the same 4, and the one 40 days ago in the 30 days before.
  if (select sum(arrivals) from seen where period = 'month' and not earlier) <> 4
     or (select sum(arrivals) from seen where period = 'month' and earlier) <> 1 then
    raise exception 'FAIL 3: the month''s counts are wrong';
  end if;
  -- Year: 5 in the last 12 months, the 400 days ago one in the 12 before.
  if (select sum(arrivals) from seen where period = 'year' and not earlier) <> 5
     or (select sum(arrivals) from seen where period = 'year' and earlier) <> 1 then
    raise exception 'FAIL 3: the year''s counts are wrong (hotel B counted, or a guest lost)';
  end if;
  -- Slots run oldest first, the period before ahead of this one.
  if (select starts from seen where period = 'week' and not earlier order by starts desc limit 1)
     <> date_trunc('day', v_local) then
    raise exception 'FAIL 4: the week does not end today, on the venue''s clock';
  end if;
end $$;
\echo 'PASS 1: every period, slot for slot, on the venue''s clock; each check in counted once, never another hotel''s'

-- ===== 2. Only those who see guests, and only their own venue =================
set local role authenticated;
select pg_temp.as_who('00000000-0000-0000-0000-0000000039a2');
do $$ begin
  perform * from public.guest_arrivals(current_setting('test.a')::uuid, 'week');
  raise exception 'FAIL 5: the kitchen saw arrivals';
exception when insufficient_privilege then null; end $$;
select pg_temp.as_who('00000000-0000-0000-0000-0000000039b1');
do $$ begin
  perform * from public.guest_arrivals(current_setting('test.a')::uuid, 'week');
  raise exception 'FAIL 6: another hotel saw hotel A''s arrivals';
exception when insufficient_privilege then null; end $$;
do $$ begin
  if (select sum(arrivals) from public.guest_arrivals(current_setting('test.b')::uuid, 'day')
      where not earlier) <> 1 then
    raise exception 'FAIL 6: hotel B''s own count is wrong';
  end if;
end $$;
insert into seen select 'b-day', a.* from public.guest_arrivals(current_setting('test.b')::uuid, 'day') a;
reset role;
do $$ begin
  if (select min(starts) from seen where period = 'b-day' and not earlier)
     <> (select min(starts) from seen where period = 'day' and not earlier) - interval '1 day' then
    raise exception 'FAIL 4: today is not each venue''s own today (the server''s clock was used)';
  end if;
end $$;
set local role authenticated;
select pg_temp.as_who('00000000-0000-0000-0000-0000000039b1');
\echo 'PASS 2: the kitchen and another hotel are refused; each hotel counts its own'

-- ===== 3. A bad period is refused =============================================
do $$ begin
  perform * from public.guest_arrivals(current_setting('test.b')::uuid, 'decade');
  raise exception 'FAIL 7: a bad period was answered';
exception when invalid_parameter_value then null; end $$;
reset role;

-- ===== 4. Nobody signed out may ask ===========================================
do $$ begin
  if has_function_privilege('anon', 'public.guest_arrivals(uuid, text)', 'execute')
     or has_function_privilege('anon', 'private.guest_arrivals(uuid, text)', 'execute') then
    raise exception 'FAIL 8: anon may run the arrivals';
  end if;
end $$;
set local role anon;
do $$ begin
  perform * from public.guest_arrivals(current_setting('test.a')::uuid, 'week');
  raise exception 'FAIL 8: anon reached the arrivals';
exception when insufficient_privilege then null; end $$;
reset role;

\echo 'PASS 3: a bad period and anon are refused'
rollback;
