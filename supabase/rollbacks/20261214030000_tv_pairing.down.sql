-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214030000_tv_pairing.sql. Never on a database with real TVs.
drop trigger if exists rooms_free_tv on public.rooms;
drop function if exists private.rooms_free_tv();
drop function if exists public.room_tvs(uuid);
drop function if exists public.unpair_tv(uuid);
drop function if exists public.pair_tv(uuid, uuid, text);
drop function if exists public.tv_whoami(text);
drop function if exists public.tv_start(text);
drop function if exists private.room_tvs(uuid);
drop function if exists private.unpair_tv(uuid);
drop function if exists private.pair_tv(uuid, uuid, text);
drop function if exists private.tv_whoami(text);
drop function if exists private.tv_start(text);
drop function if exists private.new_pair_code();
drop table if exists private.tv_pair_tries;
drop table if exists private.tv_devices;
