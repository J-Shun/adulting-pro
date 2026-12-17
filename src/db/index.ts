import "server-only";

import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and run `docker compose up -d`.",
  );
}

// In development, Next.js re-evaluates modules on every hot reload. Keeping
// the pool on globalThis reuses one pool instead of opening new connections
// each time until Postgres runs out of slots.
const globalForDb = globalThis as unknown as { pgPool?: Pool };

const pool = globalForDb.pgPool ?? new Pool({ connectionString });
if (process.env.NODE_ENV !== "production") globalForDb.pgPool = pool;

// On Vercel (Fluid compute) an instance is suspended between requests, and
// the pool's idle timer cannot run while it is. This keeps the instance
// alive until idle connections are closed, so they do not pile up on the
// database. Outside Vercel (local, CI, E2E) it does nothing.
attachDatabasePool(pool);

export const db = drizzle({ client: pool, schema });
