-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261215170100_booking_hook_event.sql: no messages from booking systems.
drop function public.hook_event(text, jsonb);
drop function private.hook_event(text, jsonb);
