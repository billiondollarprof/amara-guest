-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216170000_booking_money.sql: money on a booking, the hotel's booking
-- rule, Booked unpaid, Expired, transfer and release with refund, and check
-- in that takes money (docs/product/BOOKINGS-AND-BILLS.md sections 2 to 4).
--
--   venues.booking_payment    the hotel's rule: full, part or none
--   set_booking_rule(venue, rule)            admin access sets it
--   payments.booking_id       money paid on a booking before check in; it
--                             moves to the stay when the guest arrives
--   refunds                   money given back when a booking is released
--   bookings 'released'       released_at, released_by, release_reason
--   booking_states(venue)     each open booking: price, paid, refunded,
--                             what the rule needs, held, expired
--   booking_pay(booking, amount, method)     money taken on a booking
--   check_in_paid(...)        a walk-in, with what they paid now
--   booking_arrive(booking, meals, amount, method)
--                             a booking checks in, with what they paid now
--   booking_transfer(booking, name, phone, meals, amount, method)
--                             an unpaid booking's room goes to a walk-in
--   booking_release(booking, reason, refund, method, pin)
--                             a paid or expired booking is let go, with
--                             the PIN, refunding none, part or all
--
-- Why: Anthony, 2026-12-16. "A booked room that has not been checked in and
-- money was not paid is free for another person to check in, but it's not
-- free to be booked." "If the person ... is booked and there's paid for it,
-- nobody can check into the room until the room is free." "Check-in ...
-- there must be money paid." Releasing "require PIN", by front desk or
-- admin access, and "asks them whether they are refunding the money".
--
-- Held: a booking holds its room against walk-ins once what was paid, less
-- refunds, reaches what the hotel's rule needs: the whole price (full), or
-- any money at all (part, and none). So under every rule an unpaid booking
-- can be transferred, as he said; the rule says how much makes it safe.
--
-- Never: let a held booking's room go to anyone else; refund more than was
-- paid; take a booking payment or a refund twice for one tap (3 minutes,
-- as all money); release without the PIN; let check in skip the money
-- (only a booking already paid may arrive paying nothing more); reach
-- another venue's bookings.
-- =============================================================================

-- ===== 1. The hotel's rule ====================================================
alter table public.venues
  add column booking_payment text not null default 'none'
    check (booking_payment in ('full', 'part', 'none'));

create function private.set_booking_rule(p_venue_id uuid, p_rule text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only admin access can do this' using errcode = '42501';
  end if;
  if p_rule is null or p_rule not in ('full', 'part', 'none') then
    raise exception 'bad_rule' using errcode = '22023';
  end if;
  update public.venues set booking_payment = p_rule where id = p_venue_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'booking_rule_set', 'venues', p_venue_id::text);
end;
$$;

-- ===== 2. Money on a booking, and refunds =====================================
alter table public.bookings add constraint bookings_id_venue_unique unique (id, venue_id);

alter table public.payments alter column stay_id drop not null;
alter table public.payments add column booking_id uuid;
alter table public.payments
  add constraint payments_booking_fk foreign key (booking_id, venue_id)
    references public.bookings (id, venue_id);
alter table public.payments
  add constraint payments_for_something check (stay_id is not null or booking_id is not null);
-- Paid on a booking site: "online".
alter table public.payments drop constraint payments_method_check;
alter table public.payments
  add constraint payments_method_check
    check (method in ('cash', 'transfer', 'pos', 'card', 'online'));
create index payments_booking_idx on public.payments (booking_id) where booking_id is not null;

create table public.refunds (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references public.venues (id) on delete cascade,
  booking_id    uuid not null,
  amount_minor  bigint not null check (amount_minor between 1 and 100000000000),
  method        text not null check (method in ('cash', 'transfer', 'pos', 'card', 'online')),
  given_by      uuid references auth.users (id) on delete set null,
  given_at      timestamptz not null default now(),
  foreign key (booking_id, venue_id) references public.bookings (id, venue_id)
);
create index refunds_booking_idx on public.refunds (booking_id);
create index refunds_venue_idx on public.refunds (venue_id, given_at desc);
revoke all on public.refunds from public, anon, authenticated;
alter table public.refunds enable row level security;
grant select on public.refunds to authenticated;
create policy refunds_read on public.refunds
  for select to authenticated using ((select private.is_member(venue_id)));

-- ===== 3. Released bookings ===================================================
alter table public.bookings drop constraint bookings_status_check;
alter table public.bookings
  add constraint bookings_status_check
    check (status in ('booked', 'checked_in', 'cancelled', 'released'));
alter table public.bookings
  add column released_at timestamptz,
  add column released_by uuid references auth.users (id) on delete set null,
  add column release_reason text
    check (release_reason is null or release_reason in ('changed_mind', 'expired', 'transferred'));
alter table public.bookings
  add constraint bookings_released_check
    check ((status = 'released') = (released_at is not null and release_reason is not null));

-- ===== 4. Where a booking stands ==============================================
-- price: the room type's price a night times the nights (null: not priced).
-- needs: what the rule asks before the booking holds its room.
create function private.booking_money(p_booking_id uuid)
returns table (price_minor bigint, paid_minor bigint, refunded_minor bigint,
               needs_minor bigint, held boolean, expired boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select bk.*, ve.booking_payment as rule, t.price_minor as night
    from public.bookings bk
    join public.venues ve on ve.id = bk.venue_id
    join public.rooms r on r.id = bk.room_id
    left join public.room_types t on t.id = r.room_type_id
    where bk.id = p_booking_id
  ), m as (
    select b.*,
           b.night * (b.leaves_on - b.arrives_on) as price,
           coalesce((select sum(p.amount_minor) from public.payments p
                     where p.booking_id = b.id and p.archived_at is null), 0) as paid,
           coalesce((select sum(f.amount_minor) from public.refunds f
                     where f.booking_id = b.id), 0) as refunded
    from b
  )
  select m.price, m.paid, m.refunded,
         case when m.rule = 'full' and coalesce(m.price, 0) > 0 then m.price else 1 end,
         m.paid - m.refunded
           >= case when m.rule = 'full' and coalesce(m.price, 0) > 0 then m.price else 1 end,
         m.leaves_on <= private.venue_today(m.venue_id)
  from m
$$;

create function private.booking_states(p_venue_id uuid)
returns table (booking_id uuid, price_minor bigint, paid_minor bigint, refunded_minor bigint,
               needs_minor bigint, held boolean, expired boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_venue_id) then
    raise exception 'Not a member of this venue' using errcode = '42501';
  end if;
  return query
    select b.id, m.price_minor, m.paid_minor, m.refunded_minor, m.needs_minor, m.held, m.expired
    from public.bookings b
    cross join lateral private.booking_money(b.id) m
    where b.venue_id = p_venue_id and b.status = 'booked';
end;
$$;

-- ===== 5. Money taken on a booking ============================================
create function private.booking_pay(p_booking_id uuid, p_amount_minor bigint, p_method text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  b      public.bookings%rowtype;
  v_id   uuid;
begin
  b := private.booking_open(p_booking_id);
  if p_amount_minor is null or p_amount_minor < 1 or p_amount_minor > 100000000000 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if p_method is null or p_method not in ('cash', 'transfer', 'pos', 'card', 'online') then
    raise exception 'bad_method' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.payments
    where booking_id = b.id and taken_by is not distinct from v_user
      and amount_minor = p_amount_minor and archived_at is null
      and taken_at > now() - interval '3 minutes'
  ) then
    raise exception 'just_recorded' using errcode = '23505';
  end if;
  insert into public.payments (venue_id, booking_id, amount_minor, method, purpose, taken_by,
                               source)
  values (b.venue_id, b.id, p_amount_minor, p_method, 'room', v_user,
          case when b.source = 'webhook' and v_user is null then 'booking' else 'staff' end)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (b.venue_id, v_user, 'payment_recorded', 'payments', v_id::text);
  return v_id;
end;
$$;

-- ===== 6. Check in takes money ================================================
-- A walk-in: check in and the money now, together, or neither.
create function private.check_in_paid(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text, p_meals jsonb,
  p_amount_minor bigint, p_method text
)
returns table (stay_id uuid, visit_number integer, gold boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if p_amount_minor is null or p_amount_minor < 1 then
    raise exception 'needs_payment' using errcode = '22023';
  end if;
  select * into r from private.check_in(p_venue_id, p_room_id, p_name, p_phone,
                                        coalesce(p_meals, '{}'::jsonb));
  perform private.record_payment(r.stay_id, p_amount_minor, p_method, 'room', null);
  return query select r.stay_id, r.visit_number, r.gold;
end;
$$;

-- A booking arrives: its money moves to the stay, and what is paid now is
-- added. Nothing now is allowed only when the booking was paid already.
create function private.booking_arrive(
  p_booking_id uuid, p_meals jsonb, p_amount_minor bigint, p_method text
)
returns table (stay_id uuid, visit_number integer, gold boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_open public.bookings%rowtype;
  b      record;
  r      record;
begin
  -- Who may, and the lock, before anything about its money is read.
  v_open := private.booking_open(p_booking_id);
  select * into b from private.booking_money(v_open.id);
  if coalesce(p_amount_minor, 0) < 1 and coalesce(b.paid_minor - b.refunded_minor, 0) < 1 then
    raise exception 'needs_payment' using errcode = '22023';
  end if;
  select * into r from private.booking_check_in(p_booking_id, coalesce(p_meals, '{}'::jsonb));
  update public.payments p set stay_id = r.stay_id
  where p.booking_id = p_booking_id and p.stay_id is null;
  if coalesce(p_amount_minor, 0) >= 1 then
    perform private.record_payment(r.stay_id, p_amount_minor, p_method, 'room', null);
  end if;
  return query select r.stay_id, r.visit_number, r.gold;
end;
$$;

-- ===== 7. Transfer an unpaid booking's room to a walk-in ======================
create function private.booking_transfer(
  p_booking_id uuid, p_name text, p_phone text, p_meals jsonb,
  p_amount_minor bigint, p_method text
)
returns table (stay_id uuid, visit_number integer, gold boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  b       public.bookings%rowtype;
  m       record;
  v_today date;
  r       record;
begin
  b := private.booking_open(p_booking_id);
  select * into m from private.booking_money(b.id);
  if m.held then
    raise exception 'booking_paid' using errcode = '23505';
  end if;
  v_today := private.venue_today(b.venue_id);
  if v_today < b.arrives_on or v_today >= b.leaves_on then
    raise exception 'booking_not_today' using errcode = '22023';
  end if;
  update public.bookings
  set status = 'released', released_at = now(), released_by = (select auth.uid()),
      release_reason = 'transferred'
  where id = b.id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (b.venue_id, (select auth.uid()), 'booking_transferred', 'bookings', b.id::text);
  select * into r from private.check_in_paid(b.venue_id, b.room_id, p_name, p_phone,
                                             p_meals, p_amount_minor, p_method);
  return query select r.stay_id, r.visit_number, r.gold;
end;
$$;

-- ===== 8. Release a booking, refunding none, part or all ======================
-- Answers one word: done, wrong_pin, locked, no_pin.
create function private.booking_release(
  p_booking_id uuid, p_reason text, p_refund_minor bigint, p_method text, p_pin text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_word text;
  b      public.bookings%rowtype;
  m      record;
begin
  b := private.booking_open(p_booking_id);
  if p_reason is null or p_reason not in ('changed_mind', 'expired') then
    raise exception 'bad_reason' using errcode = '22023';
  end if;
  select * into m from private.booking_money(b.id);
  if p_reason = 'expired' and not m.expired then
    raise exception 'not_expired' using errcode = '22023';
  end if;
  if p_refund_minor is null or p_refund_minor < 0
     or p_refund_minor > m.paid_minor - m.refunded_minor then
    raise exception 'bad_refund' using errcode = '22023';
  end if;
  if p_refund_minor > 0
     and (p_method is null or p_method not in ('cash', 'transfer', 'pos', 'card', 'online')) then
    raise exception 'bad_method' using errcode = '22023';
  end if;
  -- The PIN last, so a mistake above never spends a try.
  v_word := private.pin_word(p_pin);
  if v_word <> 'ok' then
    return v_word;
  end if;
  if p_refund_minor > 0 then
    insert into public.refunds (venue_id, booking_id, amount_minor, method, given_by)
    values (b.venue_id, b.id, p_refund_minor, p_method, v_user);
  end if;
  update public.bookings
  set status = 'released', released_at = now(), released_by = v_user, release_reason = p_reason
  where id = b.id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (b.venue_id, v_user, 'booking_released', 'bookings', b.id::text);
  return 'done';
end;
$$;

-- ===== 9. The doors ===========================================================
create function public.set_booking_rule(p_venue_id uuid, p_rule text) returns void
language sql volatile security invoker set search_path = ''
as $$ select private.set_booking_rule(p_venue_id, p_rule); $$;

create function public.booking_states(p_venue_id uuid)
returns table (booking_id uuid, price_minor bigint, paid_minor bigint, refunded_minor bigint,
               needs_minor bigint, held boolean, expired boolean)
language sql stable security invoker set search_path = ''
as $$ select * from private.booking_states(p_venue_id); $$;

create function public.booking_pay(p_booking_id uuid, p_amount_minor bigint, p_method text)
returns uuid
language sql volatile security invoker set search_path = ''
as $$ select private.booking_pay(p_booking_id, p_amount_minor, p_method); $$;

create function public.check_in_paid(
  p_venue_id uuid, p_room_id uuid, p_name text, p_phone text, p_meals jsonb,
  p_amount_minor bigint, p_method text
)
returns table (stay_id uuid, visit_number integer, gold boolean)
language sql volatile security invoker set search_path = ''
as $$ select * from private.check_in_paid(p_venue_id, p_room_id, p_name, p_phone, p_meals,
                                          p_amount_minor, p_method); $$;

create function public.booking_arrive(
  p_booking_id uuid, p_meals jsonb, p_amount_minor bigint, p_method text
)
returns table (stay_id uuid, visit_number integer, gold boolean)
language sql volatile security invoker set search_path = ''
as $$ select * from private.booking_arrive(p_booking_id, p_meals, p_amount_minor, p_method); $$;

create function public.booking_transfer(
  p_booking_id uuid, p_name text, p_phone text, p_meals jsonb,
  p_amount_minor bigint, p_method text
)
returns table (stay_id uuid, visit_number integer, gold boolean)
language sql volatile security invoker set search_path = ''
as $$ select * from private.booking_transfer(p_booking_id, p_name, p_phone, p_meals,
                                             p_amount_minor, p_method); $$;

create function public.booking_release(
  p_booking_id uuid, p_reason text, p_refund_minor bigint, p_method text, p_pin text
)
returns text
language sql volatile security invoker set search_path = ''
as $$ select private.booking_release(p_booking_id, p_reason, p_refund_minor, p_method,
                                     p_pin); $$;

revoke all on function
  private.set_booking_rule(uuid, text), public.set_booking_rule(uuid, text),
  private.booking_money(uuid),
  private.booking_states(uuid), public.booking_states(uuid),
  private.booking_pay(uuid, bigint, text), public.booking_pay(uuid, bigint, text),
  private.check_in_paid(uuid, uuid, text, text, jsonb, bigint, text),
  public.check_in_paid(uuid, uuid, text, text, jsonb, bigint, text),
  private.booking_arrive(uuid, jsonb, bigint, text),
  public.booking_arrive(uuid, jsonb, bigint, text),
  private.booking_transfer(uuid, text, text, jsonb, bigint, text),
  public.booking_transfer(uuid, text, text, jsonb, bigint, text),
  private.booking_release(uuid, text, bigint, text, text),
  public.booking_release(uuid, text, bigint, text, text)
  from public, anon;
-- booking_money reads any booking: only the functions above call it.
revoke all on function private.booking_money(uuid) from authenticated;
grant execute on function
  private.set_booking_rule(uuid, text), public.set_booking_rule(uuid, text),
  private.booking_states(uuid), public.booking_states(uuid),
  private.booking_pay(uuid, bigint, text), public.booking_pay(uuid, bigint, text),
  private.check_in_paid(uuid, uuid, text, text, jsonb, bigint, text),
  public.check_in_paid(uuid, uuid, text, text, jsonb, bigint, text),
  private.booking_arrive(uuid, jsonb, bigint, text),
  public.booking_arrive(uuid, jsonb, bigint, text),
  private.booking_transfer(uuid, text, text, jsonb, bigint, text),
  public.booking_transfer(uuid, text, text, jsonb, bigint, text),
  private.booking_release(uuid, text, bigint, text, text),
  public.booking_release(uuid, text, bigint, text, text)
  to authenticated, service_role;
