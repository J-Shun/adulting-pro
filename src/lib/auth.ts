// Better Auth server instance: the single source of auth configuration.
// The route handler (src/app/api/auth/[...all]/route.ts) serves it, server
// code reads sessions through `auth.api`, and the Better Auth CLI reads this
// file to generate the Drizzle tables in src/db/auth-schema.ts.
//
// BETTER_AUTH_SECRET and BETTER_AUTH_URL are read from the environment by
// Better Auth itself.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/db";
import * as schema from "@/db/schema";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. See .env.example.`);
  }
  return value;
}

export const auth = betterAuth({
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

  advanced: {
    // Postgres generates uuid ids (gen_random_uuid()), matching the uuid
    // user_id columns of the business tables.
    database: { generateId: "uuid" },
  },

  user: {
    // Extra columns on `user` (docs/DEVELOPMENT_PLAN.md section 3).
    // input: false means the sign-up request cannot set them; only server
    // code changes them.
    additionalFields: {
      leadDaysDefault: {
        type: "number",
        required: false,
        defaultValue: 7,
        input: false,
      },
      welcomeSeenAt: {
        type: "date",
        required: false,
        input: false,
      },
      emailPaused: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      status: {
        type: ["active", "deleting"],
        required: false,
        defaultValue: "active",
        input: false,
      },
    },
  },

  // Lets auth.api calls inside Server Actions set cookies. Must stay last.
  plugins: [nextCookies()],
});
