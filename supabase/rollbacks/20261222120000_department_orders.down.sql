-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261222120000_department_orders.sql: the doors, the two functions as
-- they were, then the columns. Which department a payment was for, and who
-- took a phone order, are lost on undo; the payments and orders stay.
drop function if exists public.pay_department(uuid, text, bigint, text);
drop function if exists public.phone_order(uuid, text, jsonb);
drop function if exists public.department_bill(uuid, text);
drop function if exists public.department_guests(uuid, text, text);
drop function if exists public.set_department_pays(uuid, text, boolean);
drop function if exists private.pay_department(uuid, text, bigint, text);
drop function if exists private.phone_order(uuid, text, jsonb);
drop function if exists private.department_bill(uuid, text);
drop function if exists private.department_guests(uuid, text, text);
drop function if exists private.works_department(uuid, text);
drop function if exists private.department_money(uuid, text);
drop function if exists private.set_department_pays(uuid, text, boolean);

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
    and (m.removed_at is null
         or exists (select 1 from public.payments p
                    where p.venue_id = p_venue_id and p.taken_by = m.user_id))
    and (m.role in ('owner', 'manager', 'admin') or m.admin_access or m.can_desk)
  order by 2;
end;
$$;

alter table public.concierge_requests drop column if exists taken_by;
alter table public.payments drop column if exists area;
alter table public.departments drop column if exists takes_payment;
