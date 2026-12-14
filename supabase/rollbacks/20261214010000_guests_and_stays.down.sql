-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214010000_guests_and_stays.sql. Never on a database with real guests.
drop function if exists public.check_out(uuid);
drop function if exists public.check_in(uuid, uuid, text, text);
drop function if exists private.check_out(uuid);
drop function if exists private.check_in(uuid, uuid, text, text);
drop table if exists public.stays;
drop table if exists public.guests;
drop function if exists private.clean_phone(text);
