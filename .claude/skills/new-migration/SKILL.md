---
name: new-migration
description: Make a database change the Amara Guest way - the migration, its undo file, tests (the hotel A versus hotel B check covers every table by itself), the local run with undo and redo, planted faults, then Supabase testing. Use whenever a table, column, function, policy or grant changes.
---

# new-migration (Amara Guest)

Written 2026-12-13 from BUILD step 1.5. Improve it whenever it misses something.

1. **The migration** `supabase/migrations/<yyyymmddhhmmss>_<name>.sql`.
   Copyright line first, then a header: what, why, never.
   - Every new table: `venue_id uuid not null references public.venues on
     delete cascade` (only `venues` itself is exempt), then
     `revoke all ... from public, anon, authenticated`, grant only what is
     needed, `enable row level security`, policies through
     `private.is_member(venue_id)` or `private.has_role(venue_id, array[...])`.
   - Every new function: `revoke all ... from public, anon`. Security
     definer functions get `set search_path = ''` and name every table with
     its schema. A helper the app never calls goes in `private`.
   - Never grant `delete` or `truncate` to authenticated.
2. **The undo** `supabase/rollbacks/<same name>.down.sql`, dropping in
   reverse order. `db-test.sh` fails if it is missing.
3. **Seed hotel B** in `supabase/tests/001_isolation.sql` for the new
   table, or the isolation check fails on purpose ("no hotel B rows seeded").
4. **Behaviour tests** in a new `supabase/tests/NNN_<name>.sql`: one check
   per rule, acting as made up people, inside `begin` ... `rollback`.
   Read tables to check a result only after `reset role`. As `service_role`
   (the Worker), call the functions and nothing else: on Supabase testing it
   cannot read a table whose rights were revoked, though the local copy
   still can (2026-12-16, test 034 passed here and failed on testing).
5. **Run** `npm run check:db`: rules, isolation, behaviour, undo all, redo all.
6. **Attack it**: break the migration in several ways (RLS off, policy
   `using (true)`, a grant to anon, a missing check, **and for any function
   that reads, the venue filter taken out**) and see a test fail each time.
   The tests pass on the unbroken copy first, or every fault looks caught.
   Put the file back and run again.
7. **Supabase testing**: `NODE_USE_ENV_PROXY=1 node scripts/supabase-migrate.mjs testing`.
   Then read the security advisor
   (`GET https://api.supabase.com/v1/projects/nohdmnlvvadxcrfmyomi/advisors/security`).
   A new warning gets fixed, or written under "Accepted warnings" in
   `docs/state/SETUP.md` with the reason.
8. Live happens only at the 06:00 go live (`supabase-migrate.mjs live --live`).

A migration already on testing is never edited. Change it with a new one.

## Log (newest last)

Each time this skill is improved, add one dated line: what went wrong, and what changed.

- 2026-12-21: log started. Earlier changes are in the git history of this folder.
- 2026-12-23: a change to the testing seed is tried on a copy that holds the
  old seed, twice, as testing does (new dishes once, nothing doubled).
- 2026-12-23: with the venue filter taken out of `activity_list`, every test
  still passed, because the made up hotels had no lines newer than ours. A
  function that reads now gets that fault, and a row at the other hotel.
- 2026-12-23: `<>` in a test passes when the value is missing (null). Compare
  with `is distinct from`, so an empty answer fails too.
- 2026-12-30: in a test, call the function in one statement and read the result
  in the next. In one `if`, the read does not see what the call wrote, so a
  planted fault was missed.
