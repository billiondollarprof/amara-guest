-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- Undo for 20261213200000_foundation.sql.
--
-- Never run this on a database with real venues: it removes every venue,
-- every member and the whole log. scripts/db-test.sh runs it only on a
-- throwaway database, to prove the migration can be taken back and redone.
-- =============================================================================
drop function if exists public.create_venue(text, text, text);
drop function if exists public.log_activity(uuid, text, text, text);
drop table if exists public.activity_log;
drop table if exists public.venue_members;
drop table if exists public.venues;
drop function if exists public.has_role(uuid, text[]);
drop function if exists public.is_member(uuid);
drop function if exists public.venues_check_timezone();
