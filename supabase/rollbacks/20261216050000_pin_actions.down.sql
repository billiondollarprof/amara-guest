-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216050000_pin_actions: the PIN doors go, the old doors open again.
grant execute on function
  public.check_out(uuid), public.remove_payment(uuid),
  public.team_remove(uuid, uuid), public.booking_cancel(uuid),
  public.hook_key_new(uuid), public.hook_key_stop(uuid)
  to authenticated;
drop function public.hook_key_stop(uuid, text);
drop function public.hook_key_new(uuid, text);
drop function public.booking_cancel(uuid, text);
drop function public.team_remove(uuid, uuid, text);
drop function public.remove_payment(uuid, text);
drop function public.check_out(uuid, text);
drop function private.hook_key_stop(uuid, text);
drop function private.hook_key_new(uuid, text);
drop function private.booking_cancel(uuid, text);
drop function private.team_remove(uuid, uuid, text);
drop function private.remove_payment(uuid, text);
drop function private.check_out(uuid, text);
drop function private.pin_word(text);
