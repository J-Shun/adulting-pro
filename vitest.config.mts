import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// The database the integration tests use; src/test/db/global-setup.ts drops,
// recreates and migrates it before every run. Vitest runs with
// NODE_ENV=test, and Next.js env loading skips .env.local in that mode, so
// this comes from the shell only: CI sets TEST_DATABASE_URL, and locally the
// default matches compose.yaml.
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/adulting_pro_test";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolve the "@/*" alias from tsconfig.json (built into Vite 8).
    tsconfigPaths: true,
    alias: {
      // `import "server-only"` throws outside a React Server environment.
      // Tests import server modules (src/db, Route Handlers) directly, so
      // point it at the package's own empty file, the one Next.js uses.
      "server-only": fileURLToPath(
        new URL("./node_modules/server-only/empty.js", import.meta.url),
      ),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          // Pure logic and components; needs no database. Component tests
          // opt in to jsdom per file with `// @vitest-environment jsdom`.
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/**/*.int.test.ts"],
          setupFiles: ["./vitest.setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          // Route Handlers and queries against a real Postgres. The global
          // setup recreates and migrates the test database before each run.
          name: "integration",
          environment: "node",
          include: ["src/**/*.int.test.ts"],
          globalSetup: ["./src/test/db/global-setup.ts"],
          env: { DATABASE_URL: testDatabaseUrl },
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}", "emails/**/*.tsx"],
      // test-*.ts are test-only helpers (fast-check generators, item
      // builders); src/test holds the test harness itself.
      exclude: ["src/**/*.test.{ts,tsx}", "src/**/test-*.ts", "src/test/**"],
      thresholds: {
        // The date engine decides every status and email: keep it fully
        // covered. `pnpm test:coverage` fails if any of these drop.
        "src/lib/date/**": {
          statements: 100,
          branches: 100,
          functions: 100,
          lines: 100,
        },
      },
    },
  },
});
