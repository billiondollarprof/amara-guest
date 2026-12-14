-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214070000_restaurants.sql. Never on a database with real
-- menus: it drops every dish.
drop function if exists public.tv_show(text);
drop function if exists private.tv_show(text);
drop table if exists public.dishes;
drop function if exists private.dishes_after_write();
drop function if exists private.dishes_before_write();
alter table public.venues drop column if exists currency, drop column if exists thank_you_minutes;
