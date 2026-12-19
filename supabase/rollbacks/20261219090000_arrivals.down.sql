-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261219090000_arrivals: the arrivals counts and their index go.
drop function public.guest_arrivals(uuid, text);
drop function private.guest_arrivals(uuid, text);
drop index public.stays_venue_checked_in_idx;
