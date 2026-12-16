// Vitest global setup for the "integration" project: runs once, in the main
// process, before any integration test file. It drops, recreates and
// migrates the test database (see ./reset-database.ts).
import type { TestProject } from "vitest/node";

import { resetDatabase } from "./reset-database";

export default async function setup(project: TestProject) {
  // vitest.config.mts gives the integration project its database as
  // DATABASE_URL, the same variable src/db/index.ts reads in the tests.
  const testDatabaseUrl = project.config.env.DATABASE_URL;
  if (!testDatabaseUrl) {
    throw new Error("The integration project has no DATABASE_URL in its env");
  }
  // A wrong TEST_DATABASE_URL must not wipe dev data: the name has to end
  // in "_test".
  await resetDatabase(testDatabaseUrl, "_test");
}
