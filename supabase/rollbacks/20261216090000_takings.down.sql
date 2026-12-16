-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216090000_takings: the takings and the shift start go.
drop function public.my_shift_start();
drop function public.takings_people(uuid);
drop function public.takings(uuid, timestamptz, timestamptz, uuid);
drop function private.takings_people(uuid);
drop function private.takings(uuid, timestamptz, timestamptz, uuid);
drop function private.check_period(timestamptz, timestamptz);
