-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261231160000_stock_moves.sql. Every list asked for and given is lost.
drop function public.inventory_asks(uuid);
drop function public.inventory_arrived(uuid, uuid, jsonb);
drop function public.inventory_give(uuid, uuid, jsonb);
drop function public.inventory_ask(uuid, text, jsonb);
drop function private.inventory_asks(uuid);
drop function private.inventory_arrived(uuid, uuid, jsonb);
drop function private.inventory_give(uuid, uuid, jsonb);
drop function private.inventory_ask(uuid, text, jsonb);
drop table public.stock_ask_items;
drop table public.stock_asks;
