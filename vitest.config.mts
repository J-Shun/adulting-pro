import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolve the "@/*" alias from tsconfig.json (built into Vite 8).
    tsconfigPaths: true,
  },
  test: {
    // Pure logic (date engine, digest) runs in Node. Component tests opt in
    // per file with a `// @vitest-environment jsdom` comment at the top.
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./vitest.setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // test-*.ts are test-only helpers (fast-check generators, item builders).
      exclude: ["src/**/*.test.{ts,tsx}", "src/**/test-*.ts"],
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
