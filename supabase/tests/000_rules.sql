-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 000_rules.sql: the rules every table and function must keep, checked on
-- the whole database, so a new table that forgets one fails here.
--
--   1. RLS is on for every table in public.
--   2. Every table except venues carries venue_id (multi-tenant).
--   3. anon (somebody not signed in) has no rights on any table.
--   4. anon can run no function in public.
--   5. Every security definer function has a fixed, empty search_path
--      (Supabase's rls_auto_enable instead must be closed to every user).
--   6. authenticated cannot delete from any table, or truncate one.
--   7. is_member and has_role sit in private, out of the web API's reach.
--   8. No security definer function in public (the app's doors are invoker).
--   9. No private table can be read by anon or authenticated.
--  10. Nobody signed in can change venue_id on any table.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

do $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if bad is not null then raise exception 'FAIL 1: RLS is off on: %', bad; end if;
end $$;
\echo 'PASS 1: RLS is on for every table'

do $$
declare bad text;
begin
  select string_agg(t.tablename, ', ') into bad
  from pg_tables t
  where t.schemaname = 'public' and t.tablename <> 'venues'
    and not exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = t.tablename and c.column_name = 'venue_id'
    );
  if bad is not null then raise exception 'FAIL 2: no venue_id on: %', bad; end if;
end $$;
\echo 'PASS 2: every table carries venue_id'

do $$
declare bad text;
begin
  select string_agg(distinct table_name || ':' || privilege_type, ', ') into bad
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'PUBLIC');
  if bad is not null then raise exception 'FAIL 3: anon has rights on: %', bad; end if;
  select string_agg(distinct table_name, ', ') into bad
  from information_schema.column_privileges
  where table_schema = 'public' and grantee in ('anon', 'PUBLIC');
  if bad is not null then raise exception 'FAIL 3: anon has column rights on: %', bad; end if;
end $$;
\echo 'PASS 3: anon has no rights on any table'

do $$
declare bad text;
begin
  select string_agg(p.proname, ', ') into bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute');
  if bad is not null then raise exception 'FAIL 4: anon can run: %', bad; end if;
end $$;
\echo 'PASS 4: anon can run no function'

do $$
declare bad text;
begin
  select string_agg(p.proname, ', ') into bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.prosecdef
    and not coalesce(p.proconfig @> array['search_path=""'], false)
    -- Supabase's own function, added by "automatic RLS". Not ours to change,
    -- so instead it must be closed to every signed in user (checked below).
    and p.proname <> 'rls_auto_enable';
  if bad is not null then raise exception 'FAIL 5: search_path not fixed on: %', bad; end if;
  if to_regprocedure('public.rls_auto_enable()') is not null
     and has_function_privilege('authenticated', 'public.rls_auto_enable()', 'execute') then
    raise exception 'FAIL 5: signed in users can run rls_auto_enable';
  end if;
end $$;
\echo 'PASS 5: every security definer function has an empty search_path'

do $$
declare bad text;
begin
  select string_agg(distinct table_name || ':' || privilege_type, ', ') into bad
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated'
    and privilege_type in ('DELETE', 'TRUNCATE');
  if bad is not null then raise exception 'FAIL 6: staff can remove rows: %', bad; end if;
end $$;
\echo 'PASS 6: staff cannot delete or truncate'

-- ===== 7. The helpers live where the web API cannot call them ================
do $$
begin
  if to_regprocedure('public.is_member(uuid)') is not null
     or to_regprocedure('public.has_role(uuid, text[])') is not null then
    raise exception 'FAIL 7: is_member or has_role is back in public';
  end if;
  if has_schema_privilege('anon', 'private', 'usage') then
    raise exception 'FAIL 7: anon can reach the private schema';
  end if;
end $$;
\echo 'PASS 7: the helpers are private'

-- ===== 8. No security definer function in public ============================
-- The app's actions are invoker doors in public that call the real function
-- in private, which the web API does not serve.
do $$
declare bad text;
begin
  select string_agg(p.proname, ', ') into bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname <> 'rls_auto_enable';
  if bad is not null then raise exception 'FAIL 8: security definer in public: %', bad; end if;
end $$;
\echo 'PASS 8: no security definer function in public'

-- ===== 9. Nobody signed in can read a private table =========================
do $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relkind = 'r'
    and (has_table_privilege('authenticated', c.oid, 'select')
         or has_table_privilege('anon', c.oid, 'select'));
  if bad is not null then raise exception 'FAIL 9: readable private tables: %', bad; end if;
end $$;
\echo 'PASS 9: private tables are closed'

-- ===== 10. Nothing moves to another venue ===================================
-- Even somebody who runs two venues cannot move a row from one to the other.
do $$
declare bad text;
begin
  select string_agg(distinct table_name, ', ') into bad
  from information_schema.column_privileges
  where table_schema = 'public' and column_name = 'venue_id'
    and grantee in ('authenticated', 'anon', 'PUBLIC') and privilege_type = 'UPDATE';
  if bad is not null then raise exception 'FAIL 10: venue_id can be changed on: %', bad; end if;
end $$;
\echo 'PASS 10: no row can be moved to another venue'

rollback;
