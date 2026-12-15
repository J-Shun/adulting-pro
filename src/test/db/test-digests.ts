// Test-only helpers to inspect what the digest job wrote for one user.
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { digestNodes, digests } from "@/db/schema";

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
