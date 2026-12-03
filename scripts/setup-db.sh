#!/usr/bin/env bash
# Recreates a database with the Supabase shim and all migrations applied, in order.
# Usage: scripts/setup-db.sh <database-name>
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${1:?database name required}"
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h "${PGHOST:-localhost}" -p "${PGPORT:-5432}" -U "${PGUSER:-postgres}")

"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
"${PSQL[@]}" -d "$DB" -f "$ROOT/supabase/tests/00_supabase_shim.sql"
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort); do
  "${PSQL[@]}" -d "$DB" -f "$f"
done
echo "database $DB ready ($(ls "$ROOT"/supabase/migrations/*.sql | wc -l) migrations)"
