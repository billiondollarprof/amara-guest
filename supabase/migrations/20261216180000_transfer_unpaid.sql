-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216180000_transfer_unpaid.sql: only an UNPAID booking's room may go to
-- a walk-in (BOOKINGS-AND-BILLS.md section 3, Anthony: "an unpaid booked
-- room can take a walk-in").
--
-- Why: under the "paid in full" rule a part paid booking does not hold the
-- room, and booking_transfer let it go to a walk-in. The part payment then
-- sat on a released booking with no way to refund it. Now any money on the
-- booking refuses the transfer (booking_paid); the desk releases it with
-- its refund instead.
--
-- The staff Cancel booking door (with the PIN) is refused in the same way
-- (has_money): a booking with money on it is let go by release, which
-- records any refund. The booking system's own cancel is not changed: the
-- booking site handles the money it took.
--
-- Never: let a booking with money on it be transferred or cancelled by
-- staff without its refund being decided.
-- =============================================================================
create or replace function private.booking_transfer(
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
  -- Any money on it, held or not: the first guest's money stays theirs, so
  -- the room is let go by release, with its refund, never by transfer.
  if m.held or m.paid_minor - m.refunded_minor > 0 then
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

create or replace function private.booking_cancel(p_booking_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_word text := private.pin_word(p_pin);
  m      record;
begin
  if v_word <> 'ok' then return v_word; end if;
  select * into m from private.booking_money(p_booking_id);
  if coalesce(m.paid_minor - m.refunded_minor, 0) > 0 then
    raise exception 'has_money' using errcode = '23505';
  end if;
  perform private.booking_cancel(p_booking_id);
  return 'done';
end;
$$;
