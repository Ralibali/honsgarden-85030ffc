#!/usr/bin/env bash
# Builds a throwaway Supabase-shaped PostgreSQL database, applies every
# migration in supabase/migrations in order and runs the SQL test files.
#
#   tests/db/isolated/run.sh                 # runs tests/rls/*.sql
#   tests/db/isolated/run.sh path/to/a.sql   # runs the given files
#
# Needs PostgreSQL 15 or later server binaries. The stand-ins for pg_net,
# pg_cron, supabase_vault and pgmq are copied into the server's extension
# directory (with sudo when that directory is not writable). Nothing here
# connects to a remote database: the cluster lives in a temporary directory
# and is removed on exit.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"

if [ -z "${PG_BIN:-}" ]; then
  PG_BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -n 1 || true)"
  [ -n "$PG_BIN" ] || PG_BIN="$(dirname "$(command -v pg_ctl)")"
fi

ext_dir="$("$PG_BIN/pg_config" --sharedir)/extension"
for file in "$here"/extensions/*; do
  target="$ext_dir/$(basename "$file")"
  if ! cmp -s "$file" "$target" 2>/dev/null; then
    if [ -w "$ext_dir" ]; then cp "$file" "$target"; else sudo cp "$file" "$target"; fi
  fi
done

as_pg() {
  if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi
}

work="$(mktemp -d)"
[ "$(id -u)" = 0 ] && chown postgres "$work"
port="${ISOLATED_DB_PORT:-$((20000 + RANDOM % 20000))}"
cleanup() {
  as_pg "$PG_BIN/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

as_pg "$PG_BIN/initdb" -D "$work/data" -U postgres -A trust --no-sync >/dev/null
as_pg "$PG_BIN/pg_ctl" -D "$work/data" -l "$work/server.log" -w \
  -o "-p $port -k $work -c listen_addresses='' -c fsync=off" start >/dev/null

psql_db() {
  as_pg psql -X -q -v ON_ERROR_STOP=1 -h "$work" -p "$port" -U postgres -d postgres "$@"
}

psql_db -f "$here/supabase-shim.sql"
psql_db -f "$here/base-schema.sql"

count=0
for migration in "$root"/supabase/migrations/*.sql; do
  version="$(basename "$migration" | cut -d_ -f1)"
  if [ -f "$here/drift/$version.before.sql" ]; then
    psql_db -1 -f "$here/drift/$version.before.sql"
  fi
  if ! PGOPTIONS="-c check_function_bodies=off" psql_db -1 -f "$migration" >"$work/migration.log" 2>&1; then
    echo "Migration failed: $(basename "$migration")" >&2
    cat "$work/migration.log" >&2
    exit 1
  fi
  count=$((count + 1))
done
echo "Applied $count migrations."

if [ "$#" -eq 0 ]; then set -- "$root"/tests/rls/*.sql; fi
for test in "$@"; do
  echo "Running $(basename "$test")"
  psql_db -f "$test"
done
echo "All database tests passed."
