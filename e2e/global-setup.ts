// Runs once before the tests: every run begins with an empty, freshly
// migrated E2E database. Each test then signs in as its own user, so tests
// never see each other's data and nothing needs cleaning up. The fake LINE
// API runs for the whole run; the returned function stops it.
import { resetDatabase } from "../src/test/db/reset-database";

import { E2E_DATABASE_URL } from "./support/env";
import { startFakeLineServer } from "./support/fake-line";

export default async function globalSetup() {
  await resetDatabase(E2E_DATABASE_URL, "_e2e");
  return startFakeLineServer();
}
