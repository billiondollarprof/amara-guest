-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261222120000_department_orders.sql: orders by phone, and each
-- department's own sales, payments and receipts (REVIEW-2026-12-21 B6, B8,
-- B9; BOOKINGS-AND-BILLS.md sections 5, 6 and 8).
--
-- Why: Anthony: a guest rings the kitchen; the kitchen finds the guest in In
-- house, picks from its own menu only, and submits. Then it takes the payment
-- (where the hotel allows it) or the front desk collects. A department sees
-- and prints only what it sold. Prices are set only by admin.
--
-- What it does:
--   1. departments.takes_payment: the hotel's choice, off to start with.
--      payments.area: the department a payment was for, or null for the bill.
--      concierge_requests.taken_by: who took a phone order; null from a TV.
--   2. department_guests: the guests in house for a department: room, name,
--      and what they had from it. department_bill: one guest's lines from it.
--   3. phone_order: an order staff take on the phone. It joins the same list
--      as a TV order and is charged when it is served.
--   4. pay_department: a payment for what a department sold.
--   5. add_charge, which takes a typed price, is now for the desk only.
--   6. takings_people also names whoever has taken a payment.
--
-- Never: show a department a phone number, the room's price, the whole bill
-- or another department's sales; take a price from a screen for an order;
-- take more for a department than is owed for it.
-- =============================================================================

-- ===== 1. The columns ========================================================
alter table public.departments add column takes_payment boolean not null default false;
alter table public.payments add column area text
  constraint payments_area_check check (area is null or (area in ('kitchen', 'bar') and purpose = 'room'));
alter table public.concierge_requests
  add column taken_by uuid references auth.users (id) on delete set null;
create index concierge_requests_taken_by_idx on public.concierge_requests (taken_by)
  where taken_by is not null;

-- Admin access decides whether a department takes payment.
create function private.set_department_pays(p_venue_id uuid, p_job text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only admin access can do this' using errcode = '42501';
  end if;
  if p_job is null or p_job not in ('kitchen', 'bar') or p_on is null then
    raise exception 'bad_job' using errcode = '22023';
  end if;
  update public.departments set takes_payment = p_on, updated_at = now()
  where venue_id = p_venue_id and job = p_job;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()),
          case when p_on then 'department_pays_on' else 'department_pays_off' end,
          'departments', p_job);
end;
$$;

-- ===== 2. What a guest had from one department ===============================
-- Sold, paid for it, and still owed for it: never more than the whole stay
-- owes, so a bill settled at the desk leaves nothing to collect here. Checks
-- nobody: only the functions below call it.
create function private.department_money(p_stay_id uuid, p_job text)
returns table (sold bigint, paid bigint, owed bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select s.sold, p.paid,
         greatest(0, least(s.sold - p.paid, private.bill_owed(p_stay_id)))
  from (select coalesce(sum(amount_minor), 0)::bigint as sold from public.stay_charges
        where stay_id = p_stay_id and area = p_job and archived_at is null) s,
       (select coalesce(sum(amount_minor), 0)::bigint as paid from public.payments
        where stay_id = p_stay_id and area = p_job and archived_at is null) p
$$;

-- May this person work this department: its own job, or the desk.
create function private.works_department(p_venue_id uuid, p_job text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_job in ('kitchen', 'bar'), false)
     and (private.works_desk(p_venue_id) or private.has_role(p_venue_id, array[p_job]))
$$;

-- The guests in house: searched by name, room, or a phone number typed whole
-- (its last 7 digits or more, so a number cannot be guessed digit by digit).
create function private.department_guests(p_venue_id uuid, p_job text, p_search text)
returns table (stay_id uuid, room text, guest text, sold_minor bigint, owed_minor bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_words  text := lower(regexp_replace(btrim(coalesce(p_search, '')), '\s+', ' ', 'g'));
  v_digits text := regexp_replace(regexp_replace(coalesce(p_search, ''), '\D', '', 'g'), '^0+', '');
begin
  if not private.works_department(p_venue_id, p_job) then
    raise exception 'This is for another job' using errcode = '42501';
  end if;
  return query
  select s.id, r.number, g.name, m.sold, m.owed
  from public.stays s
  join public.rooms r on r.id = s.room_id
  join public.guests g on g.id = s.guest_id
  cross join lateral private.department_money(s.id, p_job) m
  where s.venue_id = p_venue_id and s.checked_out_at is null
    and (v_words = ''
         or position(v_words in lower(g.name)) > 0
         or position(v_words in lower(r.number)) > 0
         or (char_length(v_digits) >= 7
             and right(regexp_replace(coalesce(g.phone, ''), '\D', '', 'g'),
                       char_length(v_digits)) = v_digits))
  order by r.number;
end;
$$;

-- One guest's lines from one department, for its window and its receipt.
create function private.department_bill(p_stay_id uuid, p_job text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_stay public.stays;
begin
  select * into v_stay from public.stays where id = p_stay_id and checked_out_at is null;
  if v_stay.id is null or not private.is_member(v_stay.venue_id) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if not private.works_department(v_stay.venue_id, p_job) then
    raise exception 'This is for another job' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'room', r.number, 'guest', g.name,
      'sold_minor', m.sold, 'paid_minor', m.paid, 'owed_minor', m.owed,
      'takes_payment', private.works_desk(v_stay.venue_id) or coalesce((
        select d.takes_payment from public.departments d
        where d.venue_id = v_stay.venue_id and d.job = p_job), false),
      'charges', coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'what', c.what, 'area', c.area,
                 'amount_minor', c.amount_minor, 'added_at', c.added_at) order by c.added_at, c.id)
        from public.stay_charges c
        where c.stay_id = p_stay_id and c.area = p_job and c.archived_at is null), '[]'::jsonb),
      'payments', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'amount_minor', p.amount_minor,
                 'method', p.method, 'purpose', p.purpose, 'note', p.note,
                 'taken_at', p.taken_at) order by p.taken_at, p.id)
        from public.payments p
        where p.stay_id = p_stay_id and p.area = p_job and p.archived_at is null), '[]'::jsonb))
    from public.rooms r, public.guests g, private.department_money(p_stay_id, p_job) m
    where r.id = v_stay.room_id and g.id = v_stay.guest_id);
end;
$$;

-- ===== 3. An order taken on the phone ========================================
create function private.phone_order(p_stay_id uuid, p_job text, p_items jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_stay  public.stays;
  v_kind  text := case p_job when 'bar' then 'bar_service' else 'room_service' end;
  v_items jsonb;
  v_id    uuid;
begin
  -- The stay row is locked, so two taps at the same moment cannot both pass.
  select * into v_stay from public.stays
  where id = p_stay_id and checked_out_at is null
  for update;
  if v_stay.id is null or not private.is_member(v_stay.venue_id) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if not private.works_department(v_stay.venue_id, p_job) then
    raise exception 'This is for another job' using errcode = '42501';
  end if;
  if p_items is null or not private.order_items_ok(p_items)
     or (select count(distinct e ->> 'dish') from jsonb_array_elements(p_items) e)
        <> jsonb_array_length(p_items) then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  -- Only this department's dishes, on the menu now, with a price.
  if exists (
       select 1 from jsonb_array_elements(p_items) e
       left join public.dishes d on d.id = (e ->> 'dish')::uuid
         and d.venue_id = v_stay.venue_id and d.department = p_job and d.archived_at is null
       where d.id is null) then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  if exists (
       select 1 from jsonb_array_elements(p_items) e
       join public.dishes d on d.id = (e ->> 'dish')::uuid
       where d.sold_out or coalesce(d.price_minor, 0) < 1) then
    raise exception 'sold_out' using errcode = '22023';
  end if;
  select jsonb_agg(jsonb_build_object('dish', d.id, 'qty', (e.line ->> 'qty')::integer,
                                      'name', d.name) order by e.n)
  into v_items
  from jsonb_array_elements(p_items) with ordinality as e(line, n)
  join public.dishes d on d.id = (e.line ->> 'dish')::uuid;
  -- The same order for the same guest within 30 seconds is a double tap.
  if exists (select 1 from public.concierge_requests q
             where q.stay_id = p_stay_id and q.kind = v_kind and q.taken_by = v_user
               and q.items = v_items and q.asked_at > now() - interval '30 seconds') then
    raise exception 'just_ordered' using errcode = '23505';
  end if;
  insert into public.concierge_requests (venue_id, room_id, stay_id, kind, items, taken_by)
  values (v_stay.venue_id, v_stay.room_id, p_stay_id, v_kind, v_items, v_user)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_stay.venue_id, v_user, 'phone_order', 'concierge_requests', v_id::text);
  return v_id;
end;
$$;

-- ===== 4. A payment for what a department sold ===============================
-- The desk may always take it; the department only where the hotel allows it.
create function private.pay_department(
  p_stay_id uuid, p_job text, p_amount_minor bigint, p_method text
) returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_venue uuid;
  v_id    uuid;
begin
  -- The stay is locked, so the desk and the kitchen cannot both take it.
  select venue_id into v_venue from public.stays
  where id = p_stay_id and checked_out_at is null
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if not private.works_department(v_venue, p_job) then
    raise exception 'This is for another job' using errcode = '42501';
  end if;
  if not private.works_desk(v_venue) and not exists (
       select 1 from public.departments
       where venue_id = v_venue and job = p_job and takes_payment) then
    raise exception 'desk_collects' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('cash', 'transfer', 'pos', 'card') then
    raise exception 'bad_method' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.payments
    where stay_id = p_stay_id and taken_by = v_user and amount_minor = p_amount_minor
      and archived_at is null and taken_at > now() - interval '3 minutes'
  ) then
    raise exception 'just_recorded' using errcode = '23505';
  end if;
  if p_amount_minor is null or p_amount_minor < 1 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if p_amount_minor > (select owed from private.department_money(p_stay_id, p_job)) then
    raise exception 'too_much' using errcode = '22023';
  end if;
  insert into public.payments (venue_id, stay_id, amount_minor, method, purpose, area, taken_by)
  values (v_venue, p_stay_id, p_amount_minor, p_method, 'room', p_job, v_user)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, v_user, 'payment_recorded', 'payments', v_id::text);
  return v_id;
end;
$$;

-- ===== 5. A typed price is for the desk ======================================
create or replace function private.add_charge(
  p_stay_id uuid, p_what text, p_area text, p_amount_minor bigint
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_venue uuid;
  v_what  text := nullif(regexp_replace(btrim(coalesce(p_what, '')), '\s+', ' ', 'g'), '');
  v_id    uuid;
begin
  -- The stay row is locked, so two taps at the same moment cannot both pass.
  select venue_id into v_venue from public.stays
  where id = p_stay_id and checked_out_at is null
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if not private.works_desk(v_venue) then
    raise exception 'Only front desk or admin access can do this' using errcode = '42501';
  end if;
  if v_what is null or char_length(v_what) > 60 then
    raise exception 'bad_what' using errcode = '22023';
  end if;
  if p_area is null or p_area not in ('kitchen', 'bar', 'laundry', 'other') then
    raise exception 'bad_area' using errcode = '22023';
  end if;
  if p_amount_minor is null or p_amount_minor not between 1 and 100000000000 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  -- The same thing at the same price by the same person within 30 seconds is
  -- a double tap.
  if exists (select 1 from public.stay_charges
             where stay_id = p_stay_id and added_by = v_user and archived_at is null
               and lower(what) = lower(v_what) and amount_minor = p_amount_minor
               and added_at > now() - interval '30 seconds') then
    raise exception 'just_added' using errcode = '23505';
  end if;
  insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by)
  values (v_venue, p_stay_id, v_what, p_area, p_amount_minor, v_user)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, v_user, 'charge_added', 'stay_charges', v_id::text);
  return v_id;
end;
$$;

-- ===== 6. Admin's "Taken by" names a cook who took a payment too =============
create or replace function private.takings_people(p_venue_id uuid)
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
    and (exists (select 1 from public.payments p
                 where p.venue_id = p_venue_id and p.taken_by = m.user_id)
         or (m.removed_at is null
             and (m.role in ('owner', 'manager', 'admin') or m.admin_access or m.can_desk)))
  order by 2;
end;
$$;

-- ===== 7. The public doors ===================================================
create function public.set_department_pays(p_venue_id uuid, p_job text, p_on boolean) returns void
language sql volatile security invoker set search_path = ''
as $$ select private.set_department_pays(p_venue_id, p_job, p_on); $$;
create function public.department_guests(p_venue_id uuid, p_job text, p_search text default '')
returns table (stay_id uuid, room text, guest text, sold_minor bigint, owed_minor bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.department_guests(p_venue_id, p_job, p_search); $$;
create function public.department_bill(p_stay_id uuid, p_job text) returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.department_bill(p_stay_id, p_job); $$;
create function public.phone_order(p_stay_id uuid, p_job text, p_items jsonb) returns uuid
language sql volatile security invoker set search_path = ''
as $$ select private.phone_order(p_stay_id, p_job, p_items); $$;
create function public.pay_department(
  p_stay_id uuid, p_job text, p_amount_minor bigint, p_method text) returns uuid
language sql volatile security invoker set search_path = ''
as $$ select private.pay_department(p_stay_id, p_job, p_amount_minor, p_method); $$;

-- ===== 8. Rights =============================================================
revoke all on function private.department_money(uuid, text) from public, anon, authenticated;
revoke all on function private.works_department(uuid, text) from public, anon, authenticated;
revoke all on function
  private.set_department_pays(uuid, text, boolean), public.set_department_pays(uuid, text, boolean),
  private.department_guests(uuid, text, text), public.department_guests(uuid, text, text),
  private.department_bill(uuid, text), public.department_bill(uuid, text),
  private.phone_order(uuid, text, jsonb), public.phone_order(uuid, text, jsonb),
  private.pay_department(uuid, text, bigint, text), public.pay_department(uuid, text, bigint, text)
  from public, anon;
grant execute on function
  private.set_department_pays(uuid, text, boolean), public.set_department_pays(uuid, text, boolean),
  private.department_guests(uuid, text, text), public.department_guests(uuid, text, text),
  private.department_bill(uuid, text), public.department_bill(uuid, text),
  private.phone_order(uuid, text, jsonb), public.phone_order(uuid, text, jsonb),
  private.pay_department(uuid, text, bigint, text), public.pay_department(uuid, text, bigint, text)
  to authenticated;
