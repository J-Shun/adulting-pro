// Better Auth options that shape the database tables. Shared by the app's
// auth instance (src/lib/auth.ts) and the CLI-only instance
// (src/lib/auth.cli.ts), so `pnpm auth:generate` always sees the same tables
// as the running app.
//
// Keep this file free of database and environment imports: the CLI loads it
// outside Next.js, where `import "server-only"` (src/db/index.ts) throws.
// A plugin that adds tables belongs here too.
import type { BetterAuthOptions } from "better-auth";

export const authOptions = {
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
        required: true,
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
        required: true,
        defaultValue: false,
        input: false,
      },
      status: {
        type: ["active", "deleting"],
        required: true,
        defaultValue: "active",
        input: false,
      },
    },
  },
} satisfies BetterAuthOptions;
