import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration tests need a running PostgREST and database. They run only through scripts/test-integration.sh,
// which sets HB_INTEGRATION=1. Plain `npm test` runs the fast unit tests only.
const integration = process.env.HB_INTEGRATION === "1";

export default defineConfig({
  // Same '@/' alias as tsconfig.json, so tests can import application code.
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: integration
      ? ["tests/integration/**/*.test.ts"]
      : ["tests/unit/**/*.test.ts", "tests/scheduling/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    pool: "forks",
    fileParallelism: false,
  },
});
