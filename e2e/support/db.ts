// The test process's own connection to the E2E database: the fake Google
// sign-in writes users and sessions through it, and tests read it to check
// what the server stored. src/db/index.ts cannot be used here: it imports
// "server-only", which throws outside Next.js.
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "../../src/db/schema";

import { E2E_DATABASE_URL } from "./env";

export { schema };

export const db = drizzle({
  client: new Pool({ connectionString: E2E_DATABASE_URL, max: 2 }),
  schema,
});
