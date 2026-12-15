// The daily digest job (PRD 7). One run:
//
//   1. record: for each user with at least one node today, create today's
//      digest and its digest_nodes in one transaction. A digest that already
//      exists is left as it is, so its content never changes after it is
//      created and a rerun records nothing new.
//
// Safe to run again the same day: the UNIQUE keys on digests
// (user_id, digest_date) and digest_nodes (item_id, due_date, node) make
// every write a no-op the second time.
import "server-only";

import { and, eq, gte, isNotNull } from "drizzle-orm";

import { db } from "@/db";
import { digestNodes, digests, maintenanceItems, user } from "@/db/schema";
import { addDays, type CalendarDay } from "@/lib/date";

import { digestNodesFor, type DigestItem, type PlannedNode } from "./plan";

/** The last day a node can fire after the due date: overdue_8 (d = −8). */
const LAST_OVERDUE_NODE = 8;

export interface RecordResult {
  digestsCreated: number;
  nodesCreated: number;
  /** Users whose digest could not be recorded; a rerun tries them again. */
  errors: number;
}

type EvaluatedItem = DigestItem & { userId: string; leadDaysDefault: number };

/**
 * The items the digest looks at on `today`: active, email on, with a due
 * date, of users who have not paused all email and are not being deleted.
 * Items more than 8 days overdue are left out: they can hit no node.
 */
export function loadEvaluatedItems(
  today: CalendarDay,
): Promise<EvaluatedItem[]> {
  return db
    .select({
      id: maintenanceItems.id,
      userId: maintenanceItems.userId,
      kind: maintenanceItems.kind,
      recurrenceMode: maintenanceItems.recurrenceMode,
      intervalValue: maintenanceItems.intervalValue,
      intervalUnit: maintenanceItems.intervalUnit,
      nextDueDate: maintenanceItems.nextDueDate,
      anchorDay: maintenanceItems.anchorDay,
      leadDays: maintenanceItems.leadDays,
      lifecycle: maintenanceItems.lifecycle,
      emailEnabled: maintenanceItems.emailEnabled,
      leadDaysDefault: user.leadDaysDefault,
    })
    .from(maintenanceItems)
    .innerJoin(user, eq(user.id, maintenanceItems.userId))
    .where(
      and(
        eq(user.status, "active"),
        eq(user.emailPaused, false),
        eq(maintenanceItems.lifecycle, "active"),
        eq(maintenanceItems.emailEnabled, true),
        isNotNull(maintenanceItems.nextDueDate),
        gte(maintenanceItems.nextDueDate, addDays(today, -LAST_OVERDUE_NODE)),
      ),
    );
}

/** Creates today's digests and their nodes. */
export async function recordDigests(today: CalendarDay): Promise<RecordResult> {
  const byUser = new Map<string, EvaluatedItem[]>();
  for (const item of await loadEvaluatedItems(today)) {
    const items = byUser.get(item.userId) ?? [];
    items.push(item);
    byUser.set(item.userId, items);
  }

  const result: RecordResult = {
    digestsCreated: 0,
    nodesCreated: 0,
    errors: 0,
  };
  for (const [userId, items] of byUser) {
    // The default is the same on every row of one user.
    const nodes = digestNodesFor(items, today, items[0]!.leadDaysDefault);
    if (nodes.length === 0) continue;
    try {
      const created = await recordUserDigest(userId, today, nodes);
      if (created > 0) {
        result.digestsCreated += 1;
        result.nodesCreated += created;
      }
    } catch (error) {
      // One user's failure (such as an item deleted mid-run) must not stop
      // the others. Only the id is logged: no reminder content.
      console.error(`digest: recording failed for user ${userId}`, error);
      result.errors += 1;
    }
  }
  return result;
}

/**
 * Creates the user's digest for `today` with `nodes`, in one transaction.
 * Returns how many nodes were written: 0 when the digest already existed
 * (it is never added to) or when every node was already sent in an earlier
 * digest, in which case no digest is kept either.
 */
async function recordUserDigest(
  userId: string,
  today: CalendarDay,
  nodes: PlannedNode[],
): Promise<number> {
  return db.transaction(async (tx) => {
    const [digest] = await tx
      .insert(digests)
      .values({ userId, digestDate: today })
      .onConflictDoNothing({ target: [digests.userId, digests.digestDate] })
      .returning({ id: digests.id });
    if (!digest) return 0;

    const inserted = await tx
      .insert(digestNodes)
      .values(nodes.map((node) => ({ digestId: digest.id, ...node })))
      .onConflictDoNothing({
        target: [digestNodes.itemId, digestNodes.dueDate, digestNodes.node],
      })
      .returning({ id: digestNodes.id });

    // Nothing new to tell: no digest means no email.
    if (inserted.length === 0) {
      await tx.delete(digests).where(eq(digests.id, digest.id));
    }
    return inserted.length;
  });
}
