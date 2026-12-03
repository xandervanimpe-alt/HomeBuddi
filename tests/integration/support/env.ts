export const env = {
  /** Base URL for supabase-js, which appends /rest/v1 itself. */
  apiUrl: process.env.HB_API_URL ?? "http://localhost:54321",
  /** Must match jwt-secret in the PostgREST config written by scripts/test-integration.sh. */
  jwtSecret:
    process.env.HB_JWT_SECRET ??
    "homebuddi-local-integration-secret-32chars-min!",
  /** Superuser connection, used only to create fixtures (users, memberships). Never used by the services. */
  adminDbUrl:
    process.env.HB_ADMIN_DB_URL ??
    "postgresql://postgres@localhost:5432/homebuddi_it",
};
