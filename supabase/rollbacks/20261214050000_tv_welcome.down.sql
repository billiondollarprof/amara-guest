-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214050000_tv_welcome.sql. Removes the two functions only;
-- every stay keeps its welcome_shown_at.
drop function if exists public.tv_welcome_seen(text, uuid);
drop function if exists public.tv_now(text);
drop function if exists private.tv_welcome_seen(text, uuid);
drop function if exists private.tv_now(text);
