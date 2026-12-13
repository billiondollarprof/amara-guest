-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261213210000_sign_in_pin.sql: the PINs go, and create_venue and
-- log_activity come back to public as they were. pgcrypto stays (Supabase
-- has it already, and other things may use it).
drop function if exists public.log_activity(uuid, text, text, text);
drop function if exists public.create_venue(text, text, text);
drop function if exists public.my_pin_state();
drop function if exists public.check_my_pin(text);
drop function if exists public.set_my_pin(text);
alter function private.log_activity(uuid, text, text, text) set schema public;
alter function private.create_venue(text, text, text) set schema public;
drop function if exists private.my_pin_state();
drop function if exists private.check_my_pin(text);
drop function if exists private.set_my_pin(text);
drop function if exists private.signed_in_at();
drop table if exists private.user_pins;
