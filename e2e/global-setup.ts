// Runs once before the test server starts: every run begins with an empty,
// freshly migrated E2E database. Each test then signs in as its own user,
// so tests never see each other's data and nothing needs cleaning up.
import { resetDatabase } from "../src/test/db/reset-database";

import { E2E_DATABASE_URL } from "./support/env";

export default async function globalSetup() {
  await resetDatabase(E2E_DATABASE_URL, "_e2e");
}
