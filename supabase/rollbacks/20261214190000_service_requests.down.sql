-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214190000_service_requests.sql: the requests go.
drop table public.service_requests;
drop function private.service_requests_before_insert();
