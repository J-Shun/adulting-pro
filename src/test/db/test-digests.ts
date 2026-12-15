// Test-only helpers for one user's digests: write one directly, or inspect
// what the digest job wrote. Writing directly keeps a test to its own user;
// recordDigests() records for every user in the shared test database.
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { digestNodes, digests } from "@/db/schema";

type Digest = typeof digests.$inferSelect;

/**
 * Stores a digest of `owner` for `digestDate`, by default pending, with a
 * `due` node for each of `itemIds`.
 */
export async function digestOf(
  owner: { id: string },
  {
    digestDate,
    status = "pending",
    itemIds = [],
    lastError = null,
  }: {
    digestDate: string;
    status?: Digest["status"];
    itemIds?: string[];
    lastError?: string | null;
  },
): Promise<Digest> {
  const [digest] = await db
    .insert(digests)
    .values({ userId: owner.id, digestDate, status, lastError })
    .returning();
  if (itemIds.length > 0) {
    await db.insert(digestNodes).values(
      itemIds.map((itemId) => ({
        digestId: digest!.id,
        itemId,
        dueDate: digestDate,
        node: "due" as const,
      })),
    );
  }
  return digest!;
}

/** The user's digests, oldest day first, each with its nodes. */
export async function storedDigests(userId: string) {
  const rows = await db
    .select()
    .from(digests)
    .where(eq(digests.userId, userId))
    .orderBy(asc(digests.digestDate));
  return Promise.all(
    rows.map(async (digest) => ({
      ...digest,
      nodes: await db
        .select({
          itemId: digestNodes.itemId,
          dueDate: digestNodes.dueDate,
          node: digestNodes.node,
        })
        .from(digestNodes)
        .where(eq(digestNodes.digestId, digest.id))
        .orderBy(asc(digestNodes.createdAt), asc(digestNodes.node)),
    })),
  );
}
