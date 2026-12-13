-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- local_shim.sql
--
-- What this is: a small stand-in for the parts of Supabase that a plain
-- Postgres does not have: the anon, authenticated and service_role roles,
-- the auth schema, auth.users and auth.uid().
--
-- Why: it lets an agent test the migrations and security rules on a plain
-- Postgres in seconds, before they reach Supabase testing.
-- Carried over from Rhema, 2026-12-13.
--
-- Never: run this against Supabase itself. Supabase already has all of
-- this, and the real versions must not be replaced. scripts/db-test.sh
-- only loads this file when it is told the database is plain Postgres.
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;

-- Supabase's sign in service connects as supabase_auth_admin and adds
-- every new sign in account to auth.users.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    create role supabase_auth_admin nologin;
  end if;
end $$;

create schema if not exists auth;
-- Supabase keeps add-ons such as pgcrypto in a schema called extensions.
create schema if not exists extensions;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

create table if not exists auth.users (
  id    uuid primary key,
  email text,
  last_sign_in_at timestamptz
);

-- The same as Supabase's auth.uid(): the signed in person's id, taken from
-- the request's JWT claims.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid;
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema auth to supabase_auth_admin;
grant select, insert on auth.users to supabase_auth_admin;

-- Supabase gives every new table in public full rights for these roles.
-- Doing the same here means a migration that forgets "revoke all" fails on
-- this machine too, not only in CI (that happened in Rhema on 2026-10-29).
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
-- Supabase also lets anon, authenticated and service_role run every new
-- function in public. Copied here, so a function
-- that forgets "revoke ... from anon" fails a test here too.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
