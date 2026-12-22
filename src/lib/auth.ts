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
import { withoutOAuthTokens } from "./auth-tokens";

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

  advanced: {
    ...authOptions.advanced,
    // The client IP, used for rate limiting and stored on the session. On
    // Vercel this header holds the visitor's address alone: Vercel
    // overwrites it and does not forward one sent by the client
    // (vercel.com/docs/headers/request-headers). Better Auth trusts it only
    // when it holds exactly one address; otherwise every visitor shares one
    // rate-limit bucket. docs/DEPLOYMENT.md says how to check this after a
    // deployment. This is also the default, written out to record why it
    // is safe here.
    ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
  },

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

  // Where a Google sign-in that did not finish ends: cancelled at Google, or
  // come back too late. Better Auth adds ?error=<code>, and the page then says
  // so (US-01-AC8). Without this, production sends people to the home page
  // with no word about it. Account deletion passes an address of its own.
  onAPIError: { errorURL: "/auth" },

  // Google's tokens are never stored: see ./auth-tokens.ts. Every write to
  // the account table, on sign-up and on each sign-in, passes through here.
  databaseHooks: {
    account: {
      create: {
        before: async (account) => ({ data: withoutOAuthTokens(account) }),
      },
      update: {
        before: async (account) => ({ data: withoutOAuthTokens(account) }),
      },
    },
  },

  // Lets auth.api calls inside Server Actions set cookies. Must stay last.
  plugins: [nextCookies()],
});
