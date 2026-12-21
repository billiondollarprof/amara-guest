-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 038_departments.sql: menus by department (20261216190000_departments).
-- Every venue has a Kitchen and a Bar; only admin access renames one or sets
-- its number, and a bad name or number is refused; another hotel reads
-- none; the TV is told each dish's department and each department's name
-- and number; one order with food and drinks becomes one request for the
-- kitchen and one for the bar, each with only its own dishes; a second
-- order while either waits is refused; the bar serves only its drinks onto
-- the bill, as bar, and the kitchen cannot serve the bar's request. Made up
-- people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000038a1', 'owner-d@test.amara'),
  ('00000000-0000-0000-0000-0000000038a2', 'kitchen-d@test.amara'),
  ('00000000-0000-0000-0000-0000000038a3', 'bar-d@test.amara'),
  ('00000000-0000-0000-0000-0000000038b1', 'owner-e@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000038a1"}';
select set_config('test.d', public.create_venue('Hotel D')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000038b1"}';
select set_config('test.e', public.create_venue('Hotel E')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000038a2', 'kitchen'),
  (current_setting('test.d')::uuid, '00000000-0000-0000-0000-0000000038a3', 'bar');
insert into public.rooms (venue_id, number) values (current_setting('test.d')::uuid, '801');
insert into private.tv_devices (token_hash, venue_id, room_id, paired_at)
select repeat('d1', 32), venue_id, id, now()
from public.rooms where venue_id = current_setting('test.d')::uuid;
insert into public.guests (venue_id, name, phone) values
  (current_setting('test.d')::uuid, 'Guest D', '+2348030000381');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select g.venue_id, g.id, r.id, 1 from public.guests g
join public.rooms r on r.venue_id = g.venue_id
where g.venue_id = current_setting('test.d')::uuid;
insert into public.dishes (venue_id, section, name, price_minor, department) values
  (current_setting('test.d')::uuid, 'Mains', 'Jollof rice', 450000, 'kitchen'),
  (current_setting('test.d')::uuid, 'Cocktails', 'Chapman', 250000, 'bar');
select set_config('test.x' || md5(name), id::text, true) from public.dishes
where venue_id = current_setting('test.d')::uuid;
create function pg_temp.dish(n text) returns text language sql as $$
  select current_setting('test.x' || md5(n)) $$;
create function pg_temp.order_of(k text) returns jsonb language sql as $$
  select items from public.concierge_requests
  where venue_id = current_setting('test.d')::uuid and kind = k and done_at is null $$;
create function pg_temp.req(k text) returns uuid language sql as $$
  select id from public.concierge_requests
  where venue_id = current_setting('test.d')::uuid and kind = k $$;
grant execute on function pg_temp.dish(text), pg_temp.order_of(text), pg_temp.req(text)
  to authenticated, service_role;

-- ===== 1. A Kitchen and a Bar; admin access names them ========================
do $$ begin
  if (select string_agg(job || ':' || name, ',' order by job) from public.departments
      where venue_id = current_setting('test.d')::uuid) <> 'bar:Bar,kitchen:Kitchen' then
    raise exception 'FAIL 1: a new venue does not start with a Kitchen and a Bar';
  end if;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000038a1"}';
select public.set_department(current_setting('test.d')::uuid, 'bar', '  The   Lounge ', '2 2');
do $$
declare v text;
begin
  foreach v in array array['', 'x' || repeat('y', 30)] loop
    begin
      perform public.set_department(current_setting('test.d')::uuid, 'bar', v, null);
      raise exception 'FAIL 1: the name % was taken', v;
    exception when invalid_parameter_value then null; end;
  end loop;
  begin
    perform public.set_department(current_setting('test.d')::uuid, 'bar', 'Lounge', '12a');
    raise exception 'FAIL 1: a number with a letter was taken';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.set_department(current_setting('test.d')::uuid, 'spa', 'Spa', null);
    raise exception 'FAIL 1: a job that is not a department was taken';
  exception when invalid_parameter_value then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000038a3"}';
do $$ begin
  begin
    perform public.set_department(current_setting('test.d')::uuid, 'bar', 'Pub', null);
    raise exception 'FAIL 1: the bar renamed itself';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.departments) <> 2 then
    raise exception 'FAIL 1: the bar does not read its own hotel''s departments';
  end if;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000038b1"}';
do $$ begin
  begin
    perform public.set_department(current_setting('test.d')::uuid, 'bar', 'Pub', null);
    raise exception 'FAIL 1: another hotel renamed this one''s bar';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.departments
             where venue_id = current_setting('test.d')::uuid) then
    raise exception 'FAIL 1: another hotel read this one''s departments';
  end if;
end $$;
reset role;
do $$ begin
  if (select name || '/' || dial from public.departments
      where venue_id = current_setting('test.d')::uuid and job = 'bar') <> 'The Lounge/22' then
    raise exception 'FAIL 1: the bar was not renamed, tidy, with its number';
  end if;
end $$;
\echo 'PASS 1: a Kitchen and a Bar; only admin access names them, tidy; another hotel sees none'

-- ===== 2. The TV knows each dish's department; one order, two requests =======
set local request.jwt.claims to '{}';
set local role service_role;
do $$
declare
  v_c jsonb := public.tv_concierge(repeat('d1', 32));
  v   text;
begin
  if (select string_agg(m ->> 'name' || ':' || (m ->> 'department'), ',' order by m ->> 'name')
      from jsonb_array_elements(v_c -> 'menu') m) <> 'Chapman:bar,Jollof rice:kitchen' then
    raise exception 'FAIL 2: the menu does not carry departments (%)', v_c -> 'menu';
  end if;
  if not (v_c -> 'departments') @> '[{"job": "bar", "name": "The Lounge", "dial": "22"}]' then
    raise exception 'FAIL 2: the TV is not told the bar''s name and number';
  end if;
  v := public.tv_order(repeat('d1', 32), jsonb_build_array(
         jsonb_build_object('dish', pg_temp.dish('Jollof rice'), 'qty', 2),
         jsonb_build_object('dish', pg_temp.dish('Chapman'), 'qty', 1)));
  if v <> 'ok' then raise exception 'FAIL 2: the order answered %', v; end if;
  v := public.tv_order(repeat('d1', 32), jsonb_build_array(
         jsonb_build_object('dish', pg_temp.dish('Chapman'), 'qty', 1)));
  if v <> 'asked' then raise exception 'FAIL 2: a second drink while one waits answered %', v; end if;
end $$;
reset role;
do $$ begin
  if jsonb_array_length(pg_temp.order_of('room_service')) <> 1
     or pg_temp.order_of('room_service') -> 0 ->> 'name' <> 'Jollof rice' then
    raise exception 'FAIL 2: the kitchen''s order is %', pg_temp.order_of('room_service');
  end if;
  if jsonb_array_length(pg_temp.order_of('bar_service')) <> 1
     or pg_temp.order_of('bar_service') -> 0 ->> 'name' <> 'Chapman' then
    raise exception 'FAIL 2: the bar''s order is %', pg_temp.order_of('bar_service');
  end if;
end $$;
\echo 'PASS 2: the TV knows the departments; food goes to the kitchen and drinks to the bar'

-- ===== 3. Each serves only its own ============================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000038a2"}';
do $$ begin
  begin
    perform public.request_served(pg_temp.req('bar_service'),
      jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Chapman'), 'qty', 1)));
    raise exception 'FAIL 3: the kitchen served the bar''s order';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000038a3"}';
do $$ begin
  -- The order's own dishes are charged; what the screen sends is ignored
  -- (20261221140000), so the kitchen's food sent here charges nothing extra.
  perform public.request_served(pg_temp.req('bar_service'),
    jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Jollof rice'), 'qty', 1)));
  perform public.request_served(pg_temp.req('bar_service'),
    jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Chapman'), 'qty', 1)));
  perform public.request_served(pg_temp.req('bar_service'),
    jsonb_build_array(jsonb_build_object('dish', pg_temp.dish('Chapman'), 'qty', 1)));
end $$;
reset role;
do $$ begin
  if (select string_agg(what || '/' || area || '/' || amount_minor, ',') from public.stay_charges
      where venue_id = current_setting('test.d')::uuid) <> 'Chapman/bar/250000' then
    raise exception 'FAIL 3: the bill holds %', (select string_agg(what || '/' || area, ',')
      from public.stay_charges where venue_id = current_setting('test.d')::uuid);
  end if;
end $$;
\echo 'PASS 3: the bar serves its drinks onto the bill once, as bar; neither serves the other''s, and the screen cannot change what was ordered'
rollback;
