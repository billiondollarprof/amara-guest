-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216030000_concierge.sql: no Concierge requests, nothing switched off.
drop function public.concierge_done(uuid);
drop function private.concierge_done(uuid);
drop function public.tv_ask(text, text, text);
drop function private.tv_ask(text, text, text);
drop function public.tv_concierge(text);
drop function private.tv_concierge(text);
drop table public.concierge_requests;
alter table public.venues drop column concierge_off;
drop function private.concierge_choice_ok(text, text);
drop function private.concierge_kinds();
