// Test-only helper: each integration test creates its own users with random
// ids and emails, so test files can run in parallel against one database
// without seeing each other's rows and without truncating between tests.
import { randomUUID } from "node:crypto";

import { db } from "@/db";
import { user } from "@/db/schema";

export type TestUser = typeof user.$inferSelect;

export async function createTestUser(
  overrides: Partial<typeof user.$inferInsert> = {},
): Promise<TestUser> {
  const id = randomUUID();
  const [created] = await db
    .insert(user)
    .values({
      id,
      name: "Test User",
      email: `${id}@example.test`,
      ...overrides,
    })
    .returning();
  if (!created) throw new Error("Inserting the test user returned no row");
  return created;
}
