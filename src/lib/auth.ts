// Better Auth server instance: the single source of auth configuration.
// The route handler (src/app/api/auth/[...all]/route.ts) serves it, server
// code reads sessions through `auth.api`. Options that shape tables live in
// ./auth-options.ts, which the CLI also reads (see ./auth.cli.ts).
//
// BETTER_AUTH_SECRET and BETTER_AUTH_URL are read from the environment by
// Better Auth itself.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/db";
import * as schema from "@/db/schema";

import { authOptions } from "./auth-options";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. See .env.example.`);
  }
  return value;
}

export const auth = betterAuth({
  // uuid ids and the extra user columns: shared with the CLI instance.
  ...authOptions,

  database: drizzleAdapter(db, { provider: "pg", schema }),

  // Google is the only sign-in method (US-01-AC5). Email and password stay
  // off because Better Auth enables them only when configured.
  socialProviders: {
    google: {
      clientId: requireEnv("GOOGLE_CLIENT_ID"),
      clientSecret: requireEnv("GOOGLE_CLIENT_SECRET"),
      // Always show the account picker, so a shared computer does not sign
      // in silently with whichever Google account is active.
      prompt: "select_account",
    },
  },

  // Lets auth.api calls inside Server Actions set cookies. Must stay last.
  plugins: [nextCookies()],
});
