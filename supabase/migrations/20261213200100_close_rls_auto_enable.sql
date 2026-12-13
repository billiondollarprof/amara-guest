-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261213200100_close_rls_auto_enable.sql
--
-- What this is: stops anybody outside the database calling Supabase's own
-- function public.rls_auto_enable().
--
-- Why: both projects were made with "automatic RLS" on, which adds this
-- function, and anybody not signed in (anon) could call it through the web
-- API. Found by tests/000_rules.sql on Supabase testing, 2026-12-13. Rhema
-- closed the same hole on 2026-10-28.
--
-- "public" (every role) is named as well as anon and authenticated, because
-- Postgres lets every role run a new function by default.
--
-- The function is not on a plain local Postgres, so there this does nothing.
--
-- Never: drop or change the function itself. It is Supabase's, not ours.
-- =============================================================================
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
