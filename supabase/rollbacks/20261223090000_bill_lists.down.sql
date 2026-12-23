-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261223090000_bill_lists.sql: the list's doors go, and a discount
-- needs a name again. Charges put on by a list stay on their bills.
drop function if exists public.add_charges(uuid, jsonb);
drop function if exists private.add_charges(uuid, jsonb);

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
