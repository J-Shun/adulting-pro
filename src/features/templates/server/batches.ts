import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { maintenanceItems, starterPackBatches } from "@/db/schema";
import { anchorDayFor, type Tx } from "@/features/reminders/server/queries";
import { ApiError } from "@/lib/api/http";
import type { CalendarDay } from "@/lib/date";

import { findTemplate } from "../templates";
import { templateToReminder } from "../to-reminder";

type MaintenanceItem = typeof maintenanceItems.$inferSelect;

/** The same for the same selection, in whatever order it was checked. */
function hashOf(templateIds: string[]): string {
  return createHash("sha256")
    .update(JSON.stringify(templateIds.toSorted()))
    .digest("hex");
}

/**
 * Creates one reminder per template, all or none. Sending the same batch
 * again creates nothing and returns the first batch (`created: false`); a
 * different selection under the same id throws a 409.
 *
 * The batch row goes in first. If another request is inserting the same key,
 * this INSERT waits until that transaction ends: after a commit it inserts
 * nothing and the batch is read instead; after a rollback it goes ahead. So
 * of two simultaneous requests exactly one creates the reminders.
 */
export async function createTemplateBatch(
  userId: string,
  { batchId, templateIds }: { batchId: string; templateIds: string[] },
  today: CalendarDay,
): Promise<{ created: boolean; items: MaintenanceItem[] }> {
  const requestHash = hashOf(templateIds);
  const now = Date.now();
  const items = templateIds.map((templateId, index) => {
    const template = findTemplate(templateId);
    if (!template) throw new Error(`No template "${templateId}"`);
    const values = templateToReminder(template, today);
    return {
      ...values,
      id: randomUUID(),
      userId,
      anchorDay: anchorDayFor(values.nextDueDate),
      // Lists sort items without a date by creation time. A millisecond
      // apart, they keep the order of the confirmation screen.
      createdAt: new Date(now + index),
    };
  });

  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(starterPackBatches)
      .values({
        userId,
        id: batchId,
        requestHash,
        createdItemIds: items.map(({ id }) => id),
      })
      .onConflictDoNothing()
      .returning({ id: starterPackBatches.id });

    if (inserted.length === 0) {
      return {
        created: false,
        items: await existingBatch(tx, userId, batchId, requestHash),
      };
    }
    await tx.insert(maintenanceItems).values(items);
    return { created: true, items: await itemsOf(tx, userId, items) };
  });
}

async function existingBatch(
  tx: Tx,
  userId: string,
  batchId: string,
  requestHash: string,
): Promise<MaintenanceItem[]> {
  const [batch] = await tx
    .select()
    .from(starterPackBatches)
    .where(
      and(
        eq(starterPackBatches.userId, userId),
        eq(starterPackBatches.id, batchId),
      ),
    );
  if (!batch) throw new Error("The conflicting batch was not found");
  if (batch.requestHash !== requestHash) {
    throw new ApiError(
      "conflict",
      "剛才已經建立過一批提醒，這次的勾選沒有建立。請先到提醒清單確認",
    );
  }
  return itemsOf(
    tx,
    userId,
    batch.createdItemIds.map((id) => ({ id })),
  );
}

/** Created one millisecond apart, so creation order is the batch's order. */
function itemsOf(
  tx: Tx,
  userId: string,
  items: { id: string }[],
): Promise<MaintenanceItem[]> {
  return tx
    .select()
    .from(maintenanceItems)
    .where(
      and(
        eq(maintenanceItems.userId, userId),
        inArray(
          maintenanceItems.id,
          items.map(({ id }) => id),
        ),
      ),
    )
    .orderBy(asc(maintenanceItems.createdAt));
}
