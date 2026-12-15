-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261215190000_tv_live.sql: no live lines to the TVs.
drop function public.tv_live_venue(text);
drop function public.tv_nudge_venue(uuid, uuid);
drop function public.hook_live_venue(text);
drop function private.tv_live_venue(text);
drop function private.tv_nudge_venue(uuid, uuid);
drop function private.hook_live_venue(text);
