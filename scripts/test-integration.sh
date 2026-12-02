#!/usr/bin/env bash
# Runs the integration tests against a real PostgreSQL, PostgREST and the Supabase client.
# Requires: PostgreSQL running (PGHOST/PGPORT), PostgREST binary (POSTGREST_BIN), Node 20+.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${TEST_DB:-homebuddi_it}"
POSTGREST_BIN="${POSTGREST_BIN:-postgrest}"
PGHOST="${PGHOST:-localhost}"
    "test:db": "bash scripts/test-db.sh",
    "test:integration": "bash scripts/test-integration.sh",
PROXY_PORT="${PROXY_PORT:-54321}"
JWT_SECRET="${HB_JWT_SECRET:-homebuddi-local-integration-secret-32chars-min!}"

command -v "$POSTGREST_BIN" >/dev/null || { echo "PostgREST not found: set POSTGREST_BIN"; exit 1; }

"$ROOT/scripts/setup-db.sh" "$DB"

CONF="$(mktemp)"
cat > "$CONF" <<CONF
db-uri = "postgres://authenticator@${PGHOST}:${PGPORT}/${DB}"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "${JWT_SECRET}"
server-port = ${API_PORT}
CONF

PIDS=()
cleanup() {
  for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null || true; done
  rm -f "$CONF"
}
trap cleanup EXIT

"$POSTGREST_BIN" "$CONF" >/tmp/hb-postgrest.log 2>&1 &
PIDS+=($!)
POSTGREST_URL="http://127.0.0.1:${API_PORT}" PROXY_PORT="$PROXY_PORT" node "$ROOT/tests/integration/support/rest-proxy.mjs" >/tmp/hb-proxy.log 2>&1 &
PIDS+=($!)

for _ in $(seq 1 50); do
  if curl -fsS "http://localhost:${PROXY_PORT}/rest/v1/" >/dev/null 2>&1; then break; fi
  sleep 0.2
done
curl -fsS "http://localhost:${PROXY_PORT}/rest/v1/" >/dev/null || { echo "API did not start"; cat /tmp/hb-postgrest.log; exit 1; }

cd "$ROOT"
HB_INTEGRATION=1 \
HB_API_URL="http://localhost:${PROXY_PORT}" \
HB_JWT_SECRET="$JWT_SECRET" \
HB_ADMIN_DB_URL="postgresql://postgres@${PGHOST}:${PGPORT}/${DB}" \
npx vitest run --config vitest.config.ts
echo "integration tests passed"
