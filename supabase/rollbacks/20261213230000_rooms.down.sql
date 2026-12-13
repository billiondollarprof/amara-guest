-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261213230000_rooms.sql. Never on a database with real rooms.
drop table if exists public.rooms;
drop function if exists private.rooms_after_write();
drop function if exists private.rooms_before_write();
