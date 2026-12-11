// Auth instance for the Better Auth CLI only (`pnpm auth:generate`); the app
// never imports it. It reuses the table-shaping options without the real
// database client, because src/db/index.ts imports "server-only", which the
// CLI cannot load. Generating a Drizzle schema never connects to a database.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { authOptions } from "./auth-options";

export const auth = betterAuth({
  ...authOptions,
  database: drizzleAdapter({}, { provider: "pg" }),
});
