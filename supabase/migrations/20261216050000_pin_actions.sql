-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216050000_pin_actions.sql: the person's own PIN before the actions
-- that are hard to undo.
--
--   check_out(stay, pin)              the guest leaves, the room is free
--   remove_payment(payment, pin)      money comes off a bill
--   team_remove(venue, person, pin)   someone loses their access
--   booking_cancel(booking, pin)      a booking is cancelled
--   hook_key_new(venue, pin)          a new booking system key; the old stops
--   hook_key_stop(venue, pin)         the booking system can no longer send
--
-- Each answers in one word: done (hook_key_new answers the new key),
-- wrong_pin, locked (5 wrong PINs: sign in again, as on the lock screen)
-- or no_pin. A wrong PIN is an answer, not an error, so the count of wrong
-- tries is kept.
--
-- Why: Anthony, 2026-12-16 (OPEN.md 52, HOTEL-OPS.md item 1): "before they
-- even succeed in pressing that button, the system should ask them for
-- their PIN ... those actions are almost irreversible". As Rhema's shifts
-- (private.decide_shift): the PIN is checked by the database, never only
-- on the screen. The old doors without a PIN are closed to staff.
--
-- Never: act on a wrong PIN; let staff reach the doors without a PIN; change
-- the actions themselves (the booking system's own check out, inside
-- private.hook_event, still uses private.check_out with no person and no PIN).
-- =============================================================================

-- ===== 1. The PIN, as one word ================================================
create function private.pin_word(p_pin text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_answer text;
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    -- Typed wrong, without spending a try: the screen only sends 4 digits.
    return 'wrong_pin';
  end if;
  v_answer := private.check_my_pin(p_pin);
  return case v_answer when 'ok' then 'ok' when 'locked' then 'locked'
                       when 'no_pin' then 'no_pin' else 'wrong_pin' end;
end;
$$;

-- ===== 2. The six actions, behind the PIN =====================================
create function private.check_out(p_stay_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_word text := private.pin_word(p_pin);
begin
  if v_word <> 'ok' then return v_word; end if;
  perform private.check_out(p_stay_id);
  return 'done';
end;
$$;

create function private.remove_payment(p_payment_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_word text := private.pin_word(p_pin);
begin
  if v_word <> 'ok' then return v_word; end if;
  perform private.remove_payment(p_payment_id);
  return 'done';
end;
$$;

create function private.team_remove(p_venue_id uuid, p_user_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_word text := private.pin_word(p_pin);
begin
  if v_word <> 'ok' then return v_word; end if;
  perform private.team_remove(p_venue_id, p_user_id);
  return 'done';
end;
$$;

create function private.booking_cancel(p_booking_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_word text := private.pin_word(p_pin);
begin
  if v_word <> 'ok' then return v_word; end if;
  perform private.booking_cancel(p_booking_id);
  return 'done';
end;
$$;

create function private.hook_key_new(p_venue_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_word text := private.pin_word(p_pin);
begin
  if v_word <> 'ok' then return v_word; end if;
  return private.hook_key_new(p_venue_id);
end;
$$;

create function private.hook_key_stop(p_venue_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_word text := private.pin_word(p_pin);
begin
  if v_word <> 'ok' then return v_word; end if;
  perform private.hook_key_stop(p_venue_id);
  return 'done';
end;
$$;

-- ===== 3. The public doors ====================================================
create function public.check_out(p_stay_id uuid, p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.check_out(p_stay_id, p_pin); $$;
create function public.remove_payment(p_payment_id uuid, p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.remove_payment(p_payment_id, p_pin); $$;
create function public.team_remove(p_venue_id uuid, p_user_id uuid, p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.team_remove(p_venue_id, p_user_id, p_pin); $$;
create function public.booking_cancel(p_booking_id uuid, p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.booking_cancel(p_booking_id, p_pin); $$;
create function public.hook_key_new(p_venue_id uuid, p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.hook_key_new(p_venue_id, p_pin); $$;
create function public.hook_key_stop(p_venue_id uuid, p_pin text) returns text
language sql security invoker set search_path = ''
as $$ select private.hook_key_stop(p_venue_id, p_pin); $$;

-- ===== 4. Rights: the PIN doors open, the old doors closed to staff ===========
revoke all on function
  private.pin_word(text),
  private.check_out(uuid, text), public.check_out(uuid, text),
  private.remove_payment(uuid, text), public.remove_payment(uuid, text),
  private.team_remove(uuid, uuid, text), public.team_remove(uuid, uuid, text),
  private.booking_cancel(uuid, text), public.booking_cancel(uuid, text),
  private.hook_key_new(uuid, text), public.hook_key_new(uuid, text),
  private.hook_key_stop(uuid, text), public.hook_key_stop(uuid, text)
  from public, anon;
grant execute on function
  private.pin_word(text),
  private.check_out(uuid, text), public.check_out(uuid, text),
  private.remove_payment(uuid, text), public.remove_payment(uuid, text),
  private.team_remove(uuid, uuid, text), public.team_remove(uuid, uuid, text),
  private.booking_cancel(uuid, text), public.booking_cancel(uuid, text),
  private.hook_key_new(uuid, text), public.hook_key_new(uuid, text),
  private.hook_key_stop(uuid, text), public.hook_key_stop(uuid, text)
  to authenticated, service_role;

-- The old public doors stay (the undo file needs nothing back) but no signed
-- in person can open them. The private functions keep their rights, so the
-- PIN doors above, which run as their owner, still reach them.
revoke execute on function
  public.check_out(uuid), public.remove_payment(uuid),
  public.team_remove(uuid, uuid), public.booking_cancel(uuid),
  public.hook_key_new(uuid), public.hook_key_stop(uuid)
  from public, anon, authenticated;
