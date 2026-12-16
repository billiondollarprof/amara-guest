-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216070000_guest_bill: charges go, check out stops asking about
-- money (back to the PIN only, as 20261216050000_pin_actions left it).
drop function public.check_out_owing(uuid, text);
drop function public.restore_charge(uuid);
drop function public.remove_charge(uuid, text);
drop function public.add_charge(uuid, text, text, bigint);
drop function public.stay_owed(uuid);
drop function private.check_out_owing(uuid, text);
create or replace function private.check_out(p_stay_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_word text := private.pin_word(p_pin);
begin
  if v_word <> 'ok' then return v_word; end if;
  perform private.check_out(p_stay_id);
  return 'done';
end;
$$;
drop function private.restore_charge(uuid);
drop function private.remove_charge(uuid, text);
drop function private.add_charge(uuid, text, text, bigint);
drop table public.stay_charges;
drop function private.stay_owed(uuid);
drop function private.bill_owed(uuid);
