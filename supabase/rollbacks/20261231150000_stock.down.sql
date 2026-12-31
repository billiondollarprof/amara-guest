-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261231150000_stock.sql. Every item, number and line is lost.
drop function public.inventory_usual(uuid, text, uuid, integer);
drop function public.inventory_waste(uuid, text, uuid, integer, text);
drop function public.inventory_count(uuid, text, jsonb);
drop function public.inventory_receive(uuid, uuid, jsonb, integer, text, integer);
drop function public.inventory_list(uuid, text);
drop function private.inventory_usual(uuid, text, uuid, integer);
drop function private.inventory_waste(uuid, text, uuid, integer, text);
drop function private.inventory_count(uuid, text, jsonb);
drop function private.stock_ask_lines(jsonb, text, integer);
drop function private.inventory_receive(uuid, uuid, jsonb, integer, text, integer);
drop function private.inventory_list(uuid, text);
drop function private.stock_move(uuid, uuid, text, text, integer, text);
drop function private.stock_begin(uuid, text);
drop function private.stock_hold(uuid, text);
drop table public.stock_lines;
drop table public.stock_levels;
drop table public.stock_items;
drop function private.sees_stock(uuid, text);
drop function private.works_stock(uuid, text);
