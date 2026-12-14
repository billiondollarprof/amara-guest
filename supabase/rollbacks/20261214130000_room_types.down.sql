-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214130000_room_types.sql: rooms lose their type, and the
-- types and their prices go. Never on a database with real venues.
revoke insert (room_type_id), update (room_type_id) on public.rooms from authenticated;
drop index public.rooms_room_type_idx;
alter table public.rooms drop constraint rooms_room_type_same_venue;
alter table public.rooms drop column room_type_id;
drop table public.room_types;
drop function private.room_types_after_write();
drop function private.room_types_before_write();
