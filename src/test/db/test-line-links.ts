// Test-only helper: links a test user to a random LINE user id, as the LINE
// callback would after a successful link.
import { randomUUID } from "node:crypto";

import { db } from "@/db";
import { lineLinks } from "@/db/schema";

import { createTestUser, type TestUser } from "./test-users";

export type TestLineLink = typeof lineLinks.$inferSelect;

/** A test user with the LINE account their digests go to. */
export type LinkedTestUser = TestUser & { lineUserId: string };

/** A LINE user id in LINE's format: "U" and 32 hex digits. */
export function randomLineUserId(): string {
  return `U${randomUUID().replaceAll("-", "")}`;
}

export async function lineLinkOf(
  owner: TestUser,
  overrides: Partial<typeof lineLinks.$inferInsert> = {},
): Promise<TestLineLink> {
  const [created] = await db
    .insert(lineLinks)
    .values({
      userId: owner.id,
      lineUserId: randomLineUserId(),
      isFriend: true,
      friendStatusAt: new Date("2026-12-01T00:00:00Z"),
      ...overrides,
    })
    .returning();
  if (!created) throw new Error("Inserting the LINE link returned no row");
  return created;
}

/**
 * A test user who can receive the digest: linked to LINE and a friend of
 * the Official Account (PRD 7.2). Digest tests start from this user.
 */
export async function createLinkedUser(
  overrides: Parameters<typeof createTestUser>[0] = {},
): Promise<LinkedTestUser> {
  const owner = await createTestUser(overrides);
  const { lineUserId } = await lineLinkOf(owner);
  return { ...owner, lineUserId };
}
