-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261222090000_bill_discount.sql: the doors, then the old sum, then
-- the columns. Discounts given are lost on undo.
drop function if exists public.clear_discount(uuid, text);
drop function if exists public.set_discount(uuid, text, bigint, text, text);
drop function if exists private.clear_discount(uuid, text);
drop function if exists private.set_discount(uuid, text, bigint, text, text);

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
  return greatest(0, v_room + v_charge - v_paid);
end;
$$;

alter table public.stays
  drop constraint if exists stays_discount_whole,
  drop column if exists discount_at,
  drop column if exists discount_by,
  drop column if exists discount_note,
  drop column if exists discount_value,
  drop column if exists discount_kind;
