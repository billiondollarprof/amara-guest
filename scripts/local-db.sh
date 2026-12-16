#!/usr/bin/env bash
# Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
# =============================================================================
# local-db.sh: start the local test database, then run every migration and
# every database test on a fresh copy. Carried over from Rhema, 2026-12-13.
#
# Usage:
#   scripts/local-db.sh            start it, then run all the database tests
#   scripts/local-db.sh --start    only start it
#
# It uses a throwaway database called amara_local on port 54339. Never point
# it anywhere else.
# =============================================================================
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
# The newest Postgres installed on this machine, unless PGBIN says otherwise.
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$PGBIN/initdb" ] || { echo "FAIL: Postgres is not installed (no initdb)"; exit 1; }
ROOT="${AMARA_PG:-/var/tmp/amara-guest-pg}"
PORT=54339
URL="postgresql://postgres@127.0.0.1:$PORT/amara_local"

as_postgres() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }

# ===== 1. Create the database folder the first time ===========================
if [ ! -f "$ROOT/data/PG_VERSION" ]; then
  echo "== Creating the local database in $ROOT"
  mkdir -p "$ROOT"
  if [ "$(id -u)" = 0 ]; then chown postgres "$ROOT"; fi
  as_postgres "$PGBIN/initdb -D $ROOT/data -U postgres --auth=trust > /dev/null"
fi

# ===== 2. Start it if it is not running =======================================
if ! "$PGBIN/pg_isready" -h 127.0.0.1 -p "$PORT" -q; then
  echo "== Starting the local database on port $PORT"
  as_postgres "$PGBIN/pg_ctl -D $ROOT/data -l $ROOT/log -o '-p $PORT -k /tmp' -w start > /dev/null"
fi
if [ "${1:-}" = "--start" ]; then echo "Local database is running on port $PORT."; exit 0; fi

# ===== 3. A fresh copy, then every migration and test =========================
psql "postgresql://postgres@127.0.0.1:$PORT/postgres" -q \
  -c "drop database if exists amara_local" -c "create database amara_local" > /dev/null
"$HERE/scripts/db-test.sh" "$URL" --plain

# ===== 4. Every test again, beside the made up demo data =======================
# Testing holds the demo data (supabase/seed/testing-demo.sql), and the deploy
# runs these same tests there. A test that only passes on an empty database
# fails there, so it fails here first (found 2026-12-16, test 028).
echo "== Every test again, beside the demo data"
psql "$URL" -q -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000ade00', 'demo-owner@test.amaraguest')
on conflict (id) do nothing;
insert into public.venues (name, kind, created_by) values
  ('Demo Hotel', 'hotel', '00000000-0000-0000-0000-0000000ade00'),
  ('Demo Restaurant', 'restaurant', '00000000-0000-0000-0000-0000000ade00');
SQL
psql "$URL" -q -v ON_ERROR_STOP=1 -f "$HERE/supabase/seed/testing-demo.sql" > /dev/null
for test in "$HERE"/supabase/tests/0*.sql; do
  psql "$URL" -q -v ON_ERROR_STOP=1 -f "$test" > /dev/null 2>&1 \
    || { echo "FAIL: $(basename "$test") fails beside the demo data"; psql "$URL" -q -v ON_ERROR_STOP=1 -f "$test" 2>&1 | grep -m3 "ERROR\|FAIL"; exit 1; }
done
echo "== Every test passed beside the demo data"
