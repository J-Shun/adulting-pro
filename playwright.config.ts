// End-to-end tests (e2e/*.spec.ts) against a production build, as the
// Next.js testing guide recommends: `next dev` compiles on demand and skips
// some Cache Components checks that only `next build` makes.
//
// Locally the server is reused when one is already listening on the port,
// so `pnpm build && pnpm start -p 3100` (with the env below) in one terminal
// skips the build on every run.
import { defineConfig, devices } from "@playwright/test";

import { E2E_BASE_URL, E2E_PORT, E2E_SERVER_ENV } from "./e2e/support/env";

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // One server and one database: keep CI predictable.
  workers: isCI ? 1 : undefined,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  // Below the CI job's timeout-minutes, as Playwright's CI guide recommends.
  globalTimeout: 20 * 60 * 1000,
  // Many browsers share one production server when tests run in parallel;
  // a list can take longer than the default 5 seconds to arrive.
  expect: { timeout: 10_000 },

  use: {
    baseURL: E2E_BASE_URL,
    // "Today" is a calendar day in Taiwan, and the UI is zh-TW.
    timezoneId: "Asia/Taipei",
    locale: "zh-TW",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // Bottom navigation and bottom sheets: the small-screen layout.
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],

  webServer: {
    command: `pnpm build && pnpm start -p ${E2E_PORT}`,
    url: E2E_BASE_URL,
    reuseExistingServer: !isCI,
    env: E2E_SERVER_ENV,
    timeout: 5 * 60 * 1000,
    stdout: "pipe",
  },
});
