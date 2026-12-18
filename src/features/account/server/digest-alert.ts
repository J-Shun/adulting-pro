import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { digests } from "@/db/schema";
import type { CalendarDay } from "@/lib/date";

/**
 * Whether the user's digest of `today` was marked failed by the retry job
 * (PRD 7). Only today counts: the notice says "today's digest was not
 * sent", so yesterday's failure is no longer news. Pending, accepted and
 * skipped digests are not failures.
 */
export async function hasFailedDigest(
  userId: string,
  today: CalendarDay,
): Promise<boolean> {
  const [row] = await db
    .select({ id: digests.id })
    .from(digests)
    .where(
      and(
        eq(digests.userId, userId),
        eq(digests.digestDate, today),
        eq(digests.status, "failed"),
      ),
    );
  return row !== undefined;
}
