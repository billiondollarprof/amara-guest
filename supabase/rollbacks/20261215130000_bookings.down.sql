-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261215130000_bookings.sql: no bookings.
drop function public.rooms_free(uuid, date, date);
drop function public.booking_check_in(uuid, jsonb);
drop function public.booking_cancel(uuid);
drop function public.booking_change(uuid, uuid, text, text, date, date);
drop function public.book(uuid, uuid, text, text, date, date);
drop function private.rooms_free(uuid, date, date);
drop function private.booking_check_in(uuid, jsonb);
drop function private.booking_cancel(uuid);
drop function private.booking_change(uuid, uuid, text, text, date, date);
drop function private.booking_open(uuid);
drop function private.book(uuid, uuid, text, text, date, date);
drop function private.booking_answers(uuid, uuid, text, text, date, date, date);
drop function private.room_clash(uuid, date, date, uuid);

drop table public.bookings;
drop function private.venue_today(uuid);
