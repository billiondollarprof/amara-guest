-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261222090000_bill_discount.sql: a discount on a guest's bill (a coupon).
--
-- Why: Anthony, 2026-12-22: the bill shows what was bought, and there is a
-- place for a discount in case the hotel offers a coupon, so the front desk
-- can apply it.
--
-- What it does:
--   1. stays gets one discount: a coupon name, a kind (percent or amount), a
--      value, who set it and when. One per stay; setting another replaces it.
--   2. bill_owed takes the discount off the nights and charges, never below
--      nothing. A percent is worked out on the nights plus the charges; an
--      amount is capped at that total. The same sum is shared/src/bill.ts.
--   3. set_discount and clear_discount: front desk or admin access, with the
--      PIN, only while the guest is in. Logged.
--
-- Never: let a discount push what is owed below nothing; let anyone but the
-- desk set one; let another venue's stay be touched.
-- =============================================================================

alter table public.stays
  add column discount_kind  text check (discount_kind in ('percent', 'amount')),
  add column discount_value bigint check (discount_value between 1 and 100000000000),
  add column discount_note  text check (char_length(discount_note) between 1 and 40),
  add column discount_by    uuid references auth.users (id) on delete set null,
  add column discount_at    timestamptz,
  add constraint stays_discount_whole check (
    (discount_kind is null and discount_value is null)
    or (discount_kind is not null and discount_value is not null
        and (discount_kind = 'amount' or discount_value <= 100))
  );

-- ===== 1. What a stay still owes, less its discount ============================
create or replace function private.bill_owed(p_stay_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_stay   public.stays;
  v_tz     text;
  v_came   date;
  v_until  date;
  v_price  bigint;
  v_room   bigint;
  v_charge bigint;
  v_paid   bigint;
  v_total  bigint;
  v_off    bigint := 0;
begin
  select * into v_stay from public.stays where id = p_stay_id;
  if not found then return 0; end if;
  select timezone into v_tz from public.venues where id = v_stay.venue_id;
  v_came := (v_stay.checked_in_at at time zone v_tz)::date;
  v_until := coalesce(v_stay.expected_checkout, (now() at time zone v_tz)::date);
  select coalesce(v_stay.night_price_minor, t.price_minor, 0) into v_price
  from public.rooms r left join public.room_types t on t.id = r.room_type_id
  where r.id = v_stay.room_id;
  v_room := greatest(1, v_until - v_came) * coalesce(v_price, 0);
  select coalesce(sum(amount_minor), 0) into v_charge from public.stay_charges
  where stay_id = p_stay_id and archived_at is null;
  select coalesce(sum(amount_minor), 0) into v_paid from public.payments
  where stay_id = p_stay_id and archived_at is null and purpose = 'room';
  v_total := v_room + v_charge;
  if v_stay.discount_kind = 'percent' then
    v_off := round(v_total * v_stay.discount_value / 100.0);
  elsif v_stay.discount_kind = 'amount' then
    v_off := least(v_stay.discount_value, v_total);
  end if;
  return greatest(0, v_total - v_off - v_paid);
end;
$$;

-- ===== 2. Set a discount, with the PIN ========================================
create function private.set_discount(
  p_stay_id uuid, p_kind text, p_value bigint, p_note text, p_pin text
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_word  text;
  v_note  text := btrim(coalesce(p_note, ''));
begin
  select venue_id into v_venue from public.stays
  where id = p_stay_id and checked_out_at is null
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if not private.works_desk(v_venue) then
    raise exception 'Only front desk or admin access can give a discount' using errcode = '42501';
  end if;
  if p_kind not in ('percent', 'amount') or p_value is null or p_value < 1
     or (p_kind = 'percent' and p_value > 100)
     or char_length(v_note) not between 1 and 40 then
    raise exception 'bad_discount' using errcode = '22023';
  end if;
  v_word := private.pin_word(p_pin);
  if v_word <> 'ok' then return v_word; end if;
  update public.stays
  set discount_kind = p_kind, discount_value = p_value, discount_note = v_note,
      discount_by = (select auth.uid()), discount_at = now()
  where id = p_stay_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'discount_set', 'stays', p_stay_id::text);
  return 'done';
end;
$$;

-- ===== 3. Take it off ==========================================================
create function private.clear_discount(p_stay_id uuid, p_pin text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_word  text;
begin
  select venue_id into v_venue from public.stays
  where id = p_stay_id and checked_out_at is null
  for update;
  if v_venue is null or not private.is_member(v_venue) then
    raise exception 'That stay is not open' using errcode = '22023';
  end if;
  if not private.works_desk(v_venue) then
    raise exception 'Only front desk or admin access can take a discount off' using errcode = '42501';
  end if;
  v_word := private.pin_word(p_pin);
  if v_word <> 'ok' then return v_word; end if;
  update public.stays
  set discount_kind = null, discount_value = null, discount_note = null,
      discount_by = null, discount_at = null
  where id = p_stay_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'discount_cleared', 'stays', p_stay_id::text);
  return 'done';
end;
$$;

-- ===== 4. The doors ============================================================
create function public.set_discount(
  p_stay_id uuid, p_kind text, p_value bigint, p_note text, p_pin text
) returns text
language sql volatile security invoker set search_path = ''
as $$ select private.set_discount(p_stay_id, p_kind, p_value, p_note, p_pin); $$;
create function public.clear_discount(p_stay_id uuid, p_pin text) returns text
language sql volatile security invoker set search_path = ''
as $$ select private.clear_discount(p_stay_id, p_pin); $$;

revoke all on function
  private.set_discount(uuid, text, bigint, text, text),
  public.set_discount(uuid, text, bigint, text, text),
  private.clear_discount(uuid, text), public.clear_discount(uuid, text)
  from public, anon;
grant execute on function
  private.set_discount(uuid, text, bigint, text, text),
  public.set_discount(uuid, text, bigint, text, text),
  private.clear_discount(uuid, text), public.clear_discount(uuid, text)
  to authenticated;
