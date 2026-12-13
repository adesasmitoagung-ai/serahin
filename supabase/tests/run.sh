#!/usr/bin/env bash
# Runs migrations + isolation tests on a throwaway local Postgres (needs pg16 + pgvector).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
dir="$(mktemp -d)"; port=54329
bin="$(pg_config --bindir 2>/dev/null || echo /usr/lib/postgresql/16/bin)"
"$bin/initdb" -D "$dir" -U postgres >/dev/null
"$bin/pg_ctl" -D "$dir" -o "-p $port -k $dir" -l "$dir/log" start >/dev/null
trap '"$bin/pg_ctl" -D "$dir" stop >/dev/null; rm -rf "$dir"' EXIT
psql() { command psql -h "$dir" -p $port -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
psql -f "$here/00_local_shim.sql"
for f in "$here"/../migrations/*.sql; do echo "migrate: $(basename "$f")"; psql -f "$f"; done
for t in "$here"/[1-9]*_test.sql; do echo "test: $(basename "$t")"; psql -f "$t"; done
