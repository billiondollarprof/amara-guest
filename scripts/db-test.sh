#!/usr/bin/env bash
# Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
# =============================================================================
# db-test.sh: prove the database changes work, keep venues apart, and can be
# undone. Carried over from Rhema, 2026-12-13.
#
# In order:
#   1. (plain Postgres only) loads the Supabase stand-in;
#   2. applies every migration, oldest first;
#   3. runs every test in supabase/tests;
#   4. applies every undo file, newest first, then every migration again;
#   5. plants an outside hotel and restaurant full of everyday rows
#      (supabase/tests/outside_hotels.sql) and runs every test again, so a
#      test that reaches past its own venues fails here, not on a real
#      database (2026-12-15).
# It stops at the first failure.
#
# Usage: scripts/db-test.sh <database-url> --plain
#
# Never point this at a hosted database. Step 4 removes every table.
# =============================================================================
set -euo pipefail

DB_URL="${1:?Give the database URL as the first argument}"
MODE="${2:?Give --plain as the second argument}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"

# ===== Safety: throwaway databases on this machine only =======================
if [[ "$DB_URL" != *"@127.0.0.1:"* && "$DB_URL" != *"@localhost:"* ]]; then
  echo "Refusing: only a database on this machine. Throwaway databases only."
  exit 1
fi

# -o /dev/null hides query results; \echo lines (PASS and FAIL) still show.
run() { psql "$DB_URL" -v ON_ERROR_STOP=1 -q -o /dev/null -f "$1"; }

apply_migrations() {
  for file in "$HERE"/supabase/migrations/*.sql; do
    echo "   up:   $(basename "$file")"
    run "$file"
  done
}

run_tests() {
  for file in "$HERE"/supabase/tests/[0-9]*.sql; do
    echo "-- $(basename "$file")"
    run "$file"
  done
}

# ===== 1. Supabase stand-in ===================================================
if [[ "$MODE" == "--plain" ]]; then
  echo "== Loading the Supabase stand-in (plain Postgres)"
  run "$HERE/supabase/tests/local_shim.sql"
fi

# ===== 2. Every migration has its undo file ===================================
for file in "$HERE"/supabase/migrations/*.sql; do
  down="$HERE/supabase/rollbacks/$(basename "$file" .sql).down.sql"
  [ -f "$down" ] || { echo "FAIL: no undo file for $(basename "$file")"; exit 1; }
done

# ===== 3. Migrations, then tests ==============================================
echo "== Applying migrations"
apply_migrations
echo "== Running tests"
run_tests

# ===== 4. Undo everything, then redo it =======================================
echo "== Proving every change can be undone"
for file in $(ls -r "$HERE"/supabase/rollbacks/*.down.sql); do
  echo "   down: $(basename "$file")"
  run "$file"
done
left=$(psql "$DB_URL" -tA -c "select count(*) from pg_tables where schemaname = 'public'")
[ "$left" = "0" ] || { echo "FAIL: $left tables left after every undo"; exit 1; }
apply_migrations
echo "== Undo and redo worked"

# ===== 5. Every test again, beside venues that are not its own ================
echo "== Planting an outside hotel and restaurant, then every test again"
run "$HERE/supabase/tests/outside_hotels.sql"
run_tests
echo "== Every test passed beside other venues"
