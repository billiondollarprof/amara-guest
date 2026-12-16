-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216070000_guest_bill.sql: the guest's bill, as Rhema's inpatient bill.
--
--   stay_charges        what a guest takes, on their bill: food, a drink,
--                       laundry, anything with a price, and who added it
--   add_charge          any member of the venue puts something on a bill
--   remove_charge       admin access, with the PIN: it comes off, kept
--   restore_charge      admin access: it goes back on (within 30 days)
--   stay_owed           what the stay still owes (bill_owed does the sum):
--                       the nights at the stay's price, plus the charges,
--                       less the payments for the bill (an extra paid on
--                       the spot settles itself)
--   check_out           now answers owes, and does nothing, while money is
--                       owed
--   check_out_owing     admin access, with the PIN: the guest leaves owing,
--                       logged ("forgiving", in Anthony's word)
--
-- Why: Anthony, 2026-12-16 (OPEN.md 52, HOTEL-OPS.md item 2): "whatever a
-- guest takes is recorded against them", front desk takes payments, check
-- out shows what is owed and stops until it is paid, and only admin access
-- can let a guest leave owing. As Rhema's private.discharge_patient
-- (20261202065807): money first, then the PIN.
--
-- Never: delete a charge (it is archived, kept, logged); let one venue reach
-- another's; let anyone but admin access let a guest leave owing; spend a PIN
-- try when the answer is owes.
-- =============================================================================

-- ===== 1. The charges =========================================================
create table public.stay_charges (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references public.venues (id) on delete cascade,
  stay_id       uuid not null,
  what          text not null check (char_length(what) between 1 and 60),
  area          text not null default 'other'
                check (area in ('kitchen', 'bar', 'laundry', 'other')),
  amount_minor  bigint not null check (amount_minor between 1 and 100000000000),
  added_by      uuid references auth.users (id) on delete set null,
  added_at      timestamptz not null default now(),
  archived_at   timestamptz,
  archived_by   uuid references auth.users (id) on delete set null,
  foreign key (stay_id, venue_id) references public.stays (id, venue_id)
);
create index stay_charges_stay_idx on public.stay_charges (stay_id, added_at);
create index stay_charges_venue_idx on public.stay_charges (venue_id, added_at desc);

revoke all on public.stay_charges from public, anon, authenticated, service_role;
alter table public.stay_charges enable row level security;
grant select on public.stay_charges to authenticated;
create policy stay_charges_read on public.stay_charges
  for select to authenticated
  using ((select private.sees_guests(venue_id)));

create trigger stay_charges_too_late before update of archived_at on public.stay_charges
  for each row execute function private.too_late_to_put_back();

-- ===== 2. What a stay still owes ==============================================
-- The same rules as shared/src/bill.ts: nights from the day the guest came to
-- the day they are due out (or to today, at least one), in the venue's own
-- time zone, at the stay's price (or its room type's price today).
-- bill_owed does the sum and checks nobody: only the functions below call it.
create function private.bill_owed(p_stay_id uuid)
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

-- The door: only those who deal with guests at the stay's venue learn what
-- it owes. Anyone else gets null, as if there were no such stay.
create function private.stay_owed(p_stay_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.stays where id = p_stay_id;
  if v_venue is null
     or not (private.sees_guests(v_venue) or private.works_desk(v_venue)) then
    return null;
  end if;
  return private.bill_owed(p_stay_id);
end;
$$;

-- ===== 3. Put something on a bill =============================================
create function private.add_charge(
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

-- ===== 4. Take a charge off, put it back ======================================
create function private.remove_charge(p_charge_id uuid, p_pin text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_word  text;
begin
  select venue_id into v_venue from public.stay_charges
  where id = p_charge_id and archived_at is null
  for update;
  if v_venue is null or not private.is_admin(v_venue) then
    raise exception 'Only admin access can take a charge off a bill' using errcode = '42501';
  end if;
  v_word := private.pin_word(p_pin);
  if v_word <> 'ok' then return v_word; end if;
  update public.stay_charges set archived_at = now(), archived_by = (select auth.uid())
  where id = p_charge_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'charge_removed', 'stay_charges', p_charge_id::text);
  return 'done';
end;
$$;

create function private.restore_charge(p_charge_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.stay_charges
  where id = p_charge_id and archived_at is not null
  for update;
  if v_venue is null or not private.is_admin(v_venue) then
    raise exception 'Only admin access can put a charge back' using errcode = '42501';
  end if;
  update public.stay_charges set archived_at = null, archived_by = null where id = p_charge_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'charge_restored', 'stay_charges', p_charge_id::text);
end;
$$;

-- ===== 5. Check out: paid first =================================================
-- Answers: done, owes (nothing happens, no PIN try spent), wrong_pin, locked,
-- no_pin. The stay is locked first, so a payment taken at the same moment is
-- counted.
create or replace function private.check_out(p_stay_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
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
    raise exception 'Only front desk or admin access can do this' using errcode = '42501';
  end if;
  if private.bill_owed(p_stay_id) > 0 then return 'owes'; end if;
  v_word := private.pin_word(p_pin);
  if v_word <> 'ok' then return v_word; end if;
  perform private.check_out(p_stay_id);
  return 'done';
end;
$$;

-- Admin access lets a guest leave owing. The balance stays on the stay.
create function private.check_out_owing(p_stay_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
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
  if not private.is_admin(v_venue) then
    raise exception 'Only admin access can let a guest leave owing' using errcode = '42501';
  end if;
  v_word := private.pin_word(p_pin);
  if v_word <> 'ok' then return v_word; end if;
  if private.bill_owed(p_stay_id) > 0 then
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (v_venue, (select auth.uid()), 'left_owing', 'stays', p_stay_id::text);
  end if;
  perform private.check_out(p_stay_id);
  return 'done';
end;
$$;

-- ===== 6. The public doors ====================================================
create function public.stay_owed(p_stay_id uuid) returns bigint
language sql security invoker set search_path = ''
as $$ select private.stay_owed(p_stay_id); $$;
create function public.add_charge(p_stay_id uuid, p_what text, p_area text, p_amount_minor bigint)
returns uuid language sql security invoker set search_path = ''
as $$ select private.add_charge(p_stay_id, p_what, p_area, p_amount_minor); $$;
create function public.remove_charge(p_charge_id uuid, p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.remove_charge(p_charge_id, p_pin); $$;
create function public.restore_charge(p_charge_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.restore_charge(p_charge_id); $$;
create function public.check_out_owing(p_stay_id uuid, p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.check_out_owing(p_stay_id, p_pin); $$;

-- ===== 7. Rights ==============================================================
revoke all on function
  private.bill_owed(uuid),
  private.stay_owed(uuid), public.stay_owed(uuid),
  private.add_charge(uuid, text, text, bigint), public.add_charge(uuid, text, text, bigint),
  private.remove_charge(uuid, text), public.remove_charge(uuid, text),
  private.restore_charge(uuid), public.restore_charge(uuid),
  private.check_out_owing(uuid, text), public.check_out_owing(uuid, text)
  from public, anon;
grant execute on function
  private.add_charge(uuid, text, text, bigint), public.add_charge(uuid, text, text, bigint),
  private.remove_charge(uuid, text), public.remove_charge(uuid, text),
  private.restore_charge(uuid), public.restore_charge(uuid),
  private.check_out_owing(uuid, text), public.check_out_owing(uuid, text)
  to authenticated, service_role;
-- What a stay owes is read by those who deal with guests: the public door
-- answers only for a stay they can already see.
grant execute on function private.stay_owed(uuid), public.stay_owed(uuid)
  to authenticated, service_role;
