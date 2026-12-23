-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261223090000_bill_lists.sql: many things on a bill at once, and a
-- discount with no name.
--
-- Why: Anthony, 2026-12-23. "You should be able to put different things...
-- as much as possible" when adding to a bill. And coupons are out: staff type
-- a percent or an amount, so a discount needs no coupon name.
--
-- What it does:
--   1. add_charges: up to 20 things on one guest's bill, all of them or none,
--      each logged. Front desk or admin access only, as add_charge. The same
--      thing twice on one list is allowed (two bags of laundry); a list that
--      repeats something this person put on in the last 30 seconds is a
--      double tap, and is refused whole.
--   2. set_discount: the name may be empty. Everything else is as it was
--      (20261222090000).
--
-- Never: put half a list on a bill; let anyone but the desk type a price;
-- touch another venue's stay, or a guest who has left.
-- =============================================================================

-- ===== 1. A list of things on the bill ========================================
create function private.add_charges(p_stay_id uuid, p_items jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_venue uuid;
  v_line  jsonb;
  v_what  text;
  v_area  text;
  v_minor bigint;
  v_id    uuid;
  v_count integer := 0;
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
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  for v_line in select value from jsonb_array_elements(p_items) loop
    v_what := nullif(regexp_replace(btrim(coalesce(v_line ->> 'what', '')), '\s+', ' ', 'g'), '');
    v_area := v_line ->> 'area';
    if v_what is null or char_length(v_what) > 60 then
      raise exception 'bad_what' using errcode = '22023';
    end if;
    if v_area is null or v_area not in ('kitchen', 'bar', 'laundry', 'other') then
      raise exception 'bad_area' using errcode = '22023';
    end if;
    -- Whole numbers of the smallest unit only: never "1.5", never a word.
    if coalesce(v_line ->> 'amount_minor', '') !~ '^[0-9]{1,12}$' then
      raise exception 'bad_amount' using errcode = '22023';
    end if;
    v_minor := (v_line ->> 'amount_minor')::bigint;
    if v_minor not between 1 and 100000000000 then
      raise exception 'bad_amount' using errcode = '22023';
    end if;
    -- Put on by this person in the last 30 seconds, before this list: a
    -- double tap. This list's own lines carry this moment, so they pass.
    if exists (select 1 from public.stay_charges
               where stay_id = p_stay_id and added_by = v_user and archived_at is null
                 and lower(what) = lower(v_what) and amount_minor = v_minor
                 and added_at > now() - interval '30 seconds' and added_at < now()) then
      raise exception 'just_added' using errcode = '23505';
    end if;
    insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by)
    values (v_venue, p_stay_id, v_what, v_area, v_minor, v_user)
    returning id into v_id;
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (v_venue, v_user, 'charge_added', 'stay_charges', v_id::text);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create function public.add_charges(p_stay_id uuid, p_items jsonb) returns integer
language sql volatile security invoker set search_path = ''
as $$ select private.add_charges(p_stay_id, p_items); $$;

revoke all on function private.add_charges(uuid, jsonb), public.add_charges(uuid, jsonb)
  from public, anon;
grant execute on function private.add_charges(uuid, jsonb), public.add_charges(uuid, jsonb)
  to authenticated;

-- ===== 2. A discount needs no name ============================================
create or replace function private.set_discount(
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
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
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
  if p_kind is null or p_kind not in ('percent', 'amount') or p_value is null or p_value < 1
     or (p_kind = 'percent' and p_value > 100)
     or char_length(v_note) > 40 then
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
