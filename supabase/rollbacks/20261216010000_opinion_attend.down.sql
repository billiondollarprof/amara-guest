-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216010000_opinion_attend.sql: opinions can no longer be marked handled.
drop function public.opinion_attend(uuid);
drop function private.opinion_attend(uuid);
alter table public.opinions drop column attended_by, drop column attended_at;
