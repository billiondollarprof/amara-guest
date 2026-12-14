-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214150000_payments.sql: a stay's expected checkout, its price a night,
-- and the payments a guest makes.
--
--   stays.expected_checkout   the day the guest is due to leave
--   stays.night_price_minor   the room type's price a night when the guest
--                             checked in, kept so a later price change does
--                             not change what this guest owes
--   payments                  money in for a stay: how much, how (cash,
--                             transfer, POS, card), for the room or for an
--                             extra (laundry, a drink), and who took it
--   set_checkout              change the expected checkout
--   record_payment            the only way a payment is made
--
-- Why: Anthony, 2026-12-14 (request 31): tap a guest in house to see their
-- phone, check in time and expected checkout, change the checkout, record
-- payments and extra payments, and see how much was collected, as in Rhema.
-- Later the hotel's POS and a booking site may send payments themselves;
-- source says where a payment came from.
--
-- Never: let one venue see another's payments; delete a payment (history);
-- take the same payment twice in 3 minutes (a double tap, with a lock);
-- name a guest in the activity log.
-- =============================================================================

-- ===== 1. The stay's checkout and price =======================================
alter table public.stays
  add column expected_checkout date,
  add column night_price_minor bigint
    check (night_price_minor is null or night_price_minor between 0 and 100000000000);

-- At check in, the stay keeps the room type's price a night.
create function private.stays_take_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.night_price_minor is null then
    select t.price_minor into new.night_price_minor
    from public.rooms r join public.room_types t on t.id = r.room_type_id
    where r.id = new.room_id and t.venue_id = new.venue_id;
  end if;
  return new;
end;
$$;

create trigger stays_take_price
  before insert on public.stays
  for each row execute function private.stays_take_price();

-- ===== 2. Change the expected checkout ========================================
-- Anyone at the venue, front desk included. Not before the day they came,
-- and not more than a year away.
create function private.set_checkout(p_stay_id uuid, p_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stay public.stays%rowtype;
  v_zone text;
begin
  select * into v_stay from public.stays where id = p_stay_id for update;
  if v_stay.id is null or not private.is_member(v_stay.venue_id) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if v_stay.checked_out_at is not null then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  select timezone into v_zone from public.venues where id = v_stay.venue_id;
  if p_day is not null and (
       p_day <= (v_stay.checked_in_at at time zone v_zone)::date
       or p_day > (v_stay.checked_in_at at time zone v_zone)::date + 366) then
    raise exception 'checkout_day_out_of_range' using errcode = '22023';
  end if;
  update public.stays set expected_checkout = p_day where id = p_stay_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_stay.venue_id, (select auth.uid()), 'checkout_changed', 'stays', p_stay_id::text);
end;
$$;

-- ===== 3. payments ============================================================
-- payments point at (stay id, venue id), so stays need that pair unique.
alter table public.stays add constraint stays_id_venue_unique unique (id, venue_id);

create table public.payments (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references public.venues (id) on delete cascade,
  stay_id       uuid not null,
  amount_minor  bigint not null check (amount_minor between 1 and 100000000000),
  method        text not null check (method in ('cash', 'transfer', 'pos', 'card')),
  -- For the room, or for an extra (laundry, a drink, a late checkout).
  purpose       text not null default 'room' check (purpose in ('room', 'extra')),
  note          text check (note is null or char_length(note) between 1 and 120),
  -- Typed by staff today; the hotel's POS or a booking site later.
  source        text not null default 'staff' check (source in ('staff', 'pos', 'booking')),
  taken_by      uuid references auth.users (id) on delete set null,
  taken_at      timestamptz not null default now(),
  archived_at   timestamptz,
  -- The stay is always this venue's.
  foreign key (stay_id, venue_id) references public.stays (id, venue_id)
);
create index payments_stay_idx on public.payments (stay_id, taken_at);
create index payments_venue_idx on public.payments (venue_id, taken_at desc);

-- ===== 4. Record a payment ====================================================
create function private.record_payment(
  p_stay_id uuid, p_amount_minor bigint, p_method text,
  p_purpose text default 'room', p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_venue uuid;
  v_note  text := nullif(regexp_replace(btrim(coalesce(p_note, '')), '\s+', ' ', 'g'), '');
  v_id    uuid;
begin
  -- Lock the stay, so two taps at the same moment wait for each other.
  select venue_id into v_venue from public.stays where id = p_stay_id for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not here' using errcode = '22023';
  end if;
  -- The same amount for the same stay by the same person within 3 minutes
  -- is a double tap, not a second payment.
  if exists (
    select 1 from public.payments
    where stay_id = p_stay_id and taken_by = v_user and amount_minor = p_amount_minor
      and archived_at is null and taken_at > now() - interval '3 minutes'
  ) then
    raise exception 'just_recorded' using errcode = '23505';
  end if;
  insert into public.payments (venue_id, stay_id, amount_minor, method, purpose, note, taken_by)
  values (v_venue, p_stay_id, p_amount_minor, p_method, coalesce(p_purpose, 'room'), v_note, v_user)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, v_user, 'payment_recorded', 'payments', v_id::text);
  return v_id;
end;
$$;

-- ===== 5. The public doors ====================================================
create function public.set_checkout(p_stay_id uuid, p_day date) returns void
language sql security invoker set search_path = ''
as $$ select private.set_checkout(p_stay_id, p_day); $$;

create function public.record_payment(
  p_stay_id uuid, p_amount_minor bigint, p_method text,
  p_purpose text default 'room', p_note text default null
) returns uuid
language sql security invoker set search_path = ''
as $$ select private.record_payment(p_stay_id, p_amount_minor, p_method, p_purpose, p_note); $$;

-- ===== 6. Rights ==============================================================
revoke all on public.payments from public, anon, authenticated;
revoke all on function private.stays_take_price() from public, anon, authenticated;
revoke all on function private.set_checkout(uuid, date) from public, anon;
revoke all on function private.record_payment(uuid, bigint, text, text, text) from public, anon;
revoke all on function public.set_checkout(uuid, date) from public, anon;
revoke all on function public.record_payment(uuid, bigint, text, text, text) from public, anon;

-- Staff read payments; they add them only through record_payment.
grant select on public.payments to authenticated;
grant select, insert, update on public.payments to service_role;
grant execute on function
  private.set_checkout(uuid, date), public.set_checkout(uuid, date),
  private.record_payment(uuid, bigint, text, text, text),
  public.record_payment(uuid, bigint, text, text, text)
  to authenticated, service_role;

alter table public.payments enable row level security;
create policy payments_read on public.payments
  for select to authenticated using ((select private.is_member(venue_id)));
