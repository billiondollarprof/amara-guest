-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216190000_departments.sql: menus by department (BOOKINGS-AND-BILLS.md
-- section 9). Each venue has a Kitchen and a Bar, each with the name the
-- hotel gives it (Bar may be called Lounge) and the number a guest dials.
-- Each dish belongs to one of them, and an order goes to the one that sells
-- it: food to the kitchen, drinks to the bar.
--
--   departments                 one row per venue and job (kitchen, bar):
--                               its name and its number to dial
--   set_department(venue, job, name, dial)   admin access only
--   dishes.department           'kitchen' or 'bar'
--   concierge kind bar_service  drinks ordered from the TV, for the bar
--   request_job / request_served   bar_service goes to the bar; a request
--                               charges only its own department's dishes
--   tv_concierge                the menu now carries each dish's department,
--                               and the departments with their names and
--                               numbers
--   tv_order                    one order with food and drinks becomes one
--                               request for each department
--
-- Why: Anthony, 2026-12-16: "Separate menus per department (Bar for drinks;
-- the hotel can rename it ...), each with a tile on the TV front page", "the
-- department number at the top of its menu", "each going to the department
-- that sells it".
--
-- Never: let anyone but admin access rename a department or change its
-- number; let the kitchen charge the bar's drinks or the bar the kitchen's
-- food; take a price, a name or a department from a TV.
-- =============================================================================

-- ===== 1. The departments =====================================================
create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  venue_id    uuid not null references public.venues (id) on delete cascade,
  job         text not null check (job in ('kitchen', 'bar')),
  name        text not null check (char_length(btrim(name)) between 1 and 30),
  -- What a guest dials from the room phone: digits, * and #.
  dial        text check (dial is null or dial ~ '^[0-9*#]{1,8}$'),
  updated_at  timestamptz not null default now(),
  unique (venue_id, job)
);

revoke all on public.departments from public, anon, authenticated;
alter table public.departments enable row level security;
grant select on public.departments to authenticated;
create policy departments_read on public.departments
  for select to authenticated using (private.is_member(venue_id));

-- Every venue starts with a Kitchen and a Bar.
create function private.departments_seed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.departments (venue_id, job, name)
  values (new.id, 'kitchen', 'Kitchen'), (new.id, 'bar', 'Bar')
  on conflict (venue_id, job) do nothing;
  return new;
end;
$$;
revoke all on function private.departments_seed() from public, anon, authenticated;
create trigger venues_departments after insert on public.venues
  for each row execute function private.departments_seed();
insert into public.departments (venue_id, job, name)
select v.id, j.job, j.name
from public.venues v
cross join (values ('kitchen', 'Kitchen'), ('bar', 'Bar')) j(job, name)
on conflict (venue_id, job) do nothing;

-- Admin access renames a department and sets its number.
create function private.set_department(p_venue_id uuid, p_job text, p_name text, p_dial text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_dial text := nullif(regexp_replace(coalesce(p_dial, ''), '\s', '', 'g'), '');
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only admin access can do this' using errcode = '42501';
  end if;
  if p_job is null or p_job not in ('kitchen', 'bar') then
    raise exception 'bad_job' using errcode = '22023';
  end if;
  if char_length(v_name) not between 1 and 30 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if v_dial is not null and v_dial !~ '^[0-9*#]{1,8}$' then
    raise exception 'bad_dial' using errcode = '22023';
  end if;
  update public.departments
  set name = v_name, dial = v_dial, updated_at = now()
  where venue_id = p_venue_id and job = p_job;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'department_changed', 'departments', p_job);
end;
$$;

-- ===== 2. Each dish belongs to one department =================================
alter table public.dishes
  add column department text not null default 'kitchen'
    check (department in ('kitchen', 'bar'));
grant insert (department), update (department) on public.dishes to authenticated;

-- ===== 3. Drinks ordered from the TV go to the bar ============================
create or replace function private.concierge_kinds()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['towels', 'pillows', 'toiletries', 'cleaning', 'laundry', 'room_service',
               'bar_service', 'wake_up', 'late_checkout', 'taxi', 'airport', 'call_me']::text[]
$$;

-- The check on items was made without a name (concierge_requests_check1
-- here); found by what it checks, so any copy of the database takes this.
do $$
declare v_name text;
begin
  select conname into strict v_name from pg_constraint
  where conrelid = 'public.concierge_requests'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%jsonb_array_length(items)%';
  execute format('alter table public.concierge_requests drop constraint %I', v_name);
end $$;
alter table public.concierge_requests
  add constraint concierge_requests_items_check
    check (items is null or (kind in ('room_service', 'bar_service')
                             and jsonb_typeof(items) = 'array'
                             and jsonb_array_length(items) between 1 and 20));

create or replace function private.request_job(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind = 'room_service' then 'kitchen'
    when p_kind = 'bar_service' then 'bar'
    when p_kind in ('towels', 'pillows', 'toiletries', 'cleaning', 'laundry') then 'housekeeping'
    else 'front_desk'
  end
$$;

-- The request's own department charges only its own dishes.
create or replace function private.request_served(p_request_id uuid, p_items jsonb)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  q       public.concierge_requests%rowtype;
  v_job   text;
  v_line  jsonb;
  v_dish  public.dishes%rowtype;
  v_qty   integer;
  v_id    uuid;
  v_at    timestamptz;
begin
  select * into q from public.concierge_requests where id = p_request_id for update;
  if q.id is null or not private.may_serve(q.venue_id, q.kind) then
    raise exception 'You cannot mark this request' using errcode = '42501';
  end if;
  if q.kind not in ('room_service', 'bar_service') then
    raise exception 'not_food' using errcode = '22023';
  end if;
  v_job := private.request_job(q.kind);
  if q.done_at is not null then
    return q.done_at;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 20 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 0 and not exists (
       select 1 from public.stays
       where id = q.stay_id and venue_id = q.venue_id and checked_out_at is null) then
    raise exception 'stay_closed' using errcode = '22023';
  end if;

  for v_line in select * from jsonb_array_elements(p_items) loop
    begin
      v_qty := (v_line ->> 'qty')::integer;
      select * into v_dish from public.dishes
      where id = (v_line ->> 'dish')::uuid and venue_id = q.venue_id and archived_at is null;
    exception when others then
      raise exception 'bad_items' using errcode = '22023';
    end;
    if v_dish.id is null or v_qty is null or v_qty not between 1 and 20
       or v_dish.department <> v_job then
      raise exception 'bad_items' using errcode = '22023';
    end if;
    if v_dish.price_minor is null or v_dish.price_minor < 1 then
      raise exception 'no_price' using errcode = '22023';
    end if;
    insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by)
    values (q.venue_id, q.stay_id,
            left(case when v_qty > 1 then v_qty || ' × ' else '' end || btrim(v_dish.name), 60),
            v_job, v_dish.price_minor * v_qty, v_user)
    returning id into v_id;
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (q.venue_id, v_user, 'charge_added', 'stay_charges', v_id::text);
  end loop;

  update public.concierge_requests
  set done_at = now(), done_by = v_user
  where id = p_request_id
  returning done_at into v_at;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (q.venue_id, v_user, 'concierge_done', 'concierge_requests', p_request_id::text);
  return v_at;
end;
$$;

-- ===== 4. The TV: the menu with departments ===================================
create or replace function private.tv_concierge(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', ve.kind,
    'off', to_jsonb(ve.concierge_off),
    'guest', s.id is not null,
    'asks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', q.kind, 'choice', q.choice,
               'askedAt', q.asked_at, 'doneAt', q.done_at)
             order by q.asked_at desc)
      from (select * from public.concierge_requests q
            where q.stay_id = s.id order by q.asked_at desc limit 20) q
    ), '[]'::jsonb),
    'menu', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', d.id, 'section', d.section, 'name', d.name,
               'priceMinor', d.price_minor, 'department', d.department)
             order by d.department desc, d.sort_order, d.name)
      from (select * from public.dishes d
            where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
              and d.price_minor is not null and d.price_minor > 0
            order by d.department desc, d.sort_order, d.name limit 120) d
    ), '[]'::jsonb),
    'departments', coalesce((
      select jsonb_agg(jsonb_build_object('job', p.job, 'name', p.name, 'dial', p.dial)
             order by p.job desc)
      from public.departments p where p.venue_id = ve.id
    ), '[]'::jsonb)
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
$$;

-- ===== 5. The TV: one order, one request per department =======================
create or replace function private.tv_order(p_token_hash text, p_items jsonb)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room  public.rooms;
  v_venue public.venues;
  v_stay  uuid;
  v_line  jsonb;
  v_job   text;
  v_kind  text;
  v_jobs  text[];
begin
  select r.* into v_room
  from private.tv_devices t join public.rooms r on r.id = t.room_id
  where t.token_hash = p_token_hash and t.room_id is not null;
  if v_room.id is null then
    return 'unknown';
  end if;
  select * into v_venue from public.venues where id = v_room.venue_id;
  if v_venue.kind <> 'hotel' then
    return 'off';
  end if;
  if p_items is null or not private.order_items_ok(p_items) then
    return 'bad';
  end if;
  -- One line per dish: the same dish twice is a bad order.
  if (select count(distinct e ->> 'dish') from jsonb_array_elements(p_items) e)
     <> jsonb_array_length(p_items) then
    return 'bad';
  end if;
  for v_line in select * from jsonb_array_elements(p_items) loop
    if not exists (
         select 1 from public.dishes d
         where d.id = (v_line ->> 'dish')::uuid and d.venue_id = v_room.venue_id
           and d.archived_at is null) then
      return 'bad';
    end if;
    if not exists (
         select 1 from public.dishes d
         where d.id = (v_line ->> 'dish')::uuid and not d.sold_out
           and d.price_minor is not null and d.price_minor > 0) then
      return 'sold_out';
    end if;
  end loop;
  -- The departments this order goes to; either one switched off refuses it.
  select array_agg(distinct d.department) into v_jobs
  from jsonb_array_elements(p_items) e
  join public.dishes d on d.id = (e ->> 'dish')::uuid;
  if ('kitchen' = any (v_jobs) and 'room_service' = any (v_venue.concierge_off))
     or ('bar' = any (v_jobs) and 'bar_service' = any (v_venue.concierge_off)) then
    return 'off';
  end if;
  -- The open stay, locked, so two presses at once cannot both pass.
  select s.id into v_stay from public.stays s
  where s.room_id = v_room.id and s.venue_id = v_room.venue_id and s.checked_out_at is null
  for update;
  if v_stay is null then
    return 'no_guest';
  end if;
  if exists (select 1 from public.concierge_requests q
             where q.stay_id = v_stay and q.done_at is null
               and private.request_job(q.kind) = any (v_jobs)
               and q.kind in ('room_service', 'bar_service')) then
    return 'asked';
  end if;
  if (select count(*) from public.concierge_requests q
      where q.stay_id = v_stay and q.asked_at > now() - interval '1 hour')
     + cardinality(v_jobs) > 20 then
    return 'busy';
  end if;
  foreach v_job in array v_jobs loop
    v_kind := case v_job when 'bar' then 'bar_service' else 'room_service' end;
    insert into public.concierge_requests (venue_id, room_id, stay_id, kind, items)
    values (v_room.venue_id, v_room.id, v_stay, v_kind, (
      select jsonb_agg(jsonb_build_object('dish', d.id, 'qty', (e.line ->> 'qty')::integer,
                                          'name', d.name) order by e.n)
      from jsonb_array_elements(p_items) with ordinality as e(line, n)
      join public.dishes d on d.id = (e.line ->> 'dish')::uuid
      where d.department = v_job));
  end loop;
  insert into public.activity_log (venue_id, action, record_table, record_id)
  values (v_room.venue_id, 'concierge_asked', 'rooms', v_room.id::text);
  return 'ok';
end;
$$;

-- ===== 6. The doors ===========================================================
create function public.set_department(p_venue_id uuid, p_job text, p_name text, p_dial text)
returns void
language sql volatile security invoker set search_path = ''
as $$ select private.set_department(p_venue_id, p_job, p_name, p_dial); $$;

revoke all on function private.set_department(uuid, text, text, text),
  public.set_department(uuid, text, text, text) from public, anon;
grant execute on function private.set_department(uuid, text, text, text),
  public.set_department(uuid, text, text, text) to authenticated;
