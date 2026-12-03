#!/usr/bin/env bash
# Builds a fresh database and runs the SQL schema and RLS tests.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${TEST_DB:-homebuddi_test}"
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h "${PGHOST:-localhost}" -p "${PGPORT:-5432}" -U "${PGUSER:-postgres}")

bash "$ROOT/scripts/setup-db.sh" "$DB"
"${PSQL[@]}" -d "$DB" -f "$ROOT/supabase/tests/database/schema_and_rls_test.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/supabase/tests/database/room_dashboard_test.sql"
echo "database tests passed"
