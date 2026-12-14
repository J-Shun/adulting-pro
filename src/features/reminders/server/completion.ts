import "server-only";

import { sql } from "drizzle-orm";

import { maintenanceLogs } from "@/db/schema";
import { ApiError } from "@/lib/api/http";
import { canComplete, nextDueAfterCompletion } from "@/lib/date";

import type { Completion } from "../schemas";
import { changeReminder, updateReminderRow } from "./queries";

/**
 * Completes the user's reminder on `completedOn` (already checked not to be
 * in the future): adds a log row and moves the item on, in one transaction.
 *
 * Throws a 404 for a missing or someone else's item, and a 409 for an item
 * that cannot be completed now or whose due date is no longer the expected
 * one (see completeReminderSchemaFor).
 */
export function completeReminder(
  userId: string,
  id: string,
  { completedOn, expectedDueDate }: Completion,
) {
  return changeReminder(userId, id, async (current, tx) => {
    if (!canComplete(current)) {
      throw new ApiError(
        "conflict",
        current.lifecycle === "active"
          ? "請先完成設定，才能標記完成"
          : "只有進行中的項目可以標記完成",
      );
    }
    // Compared under the row lock, so of two identical requests the second
    // one sees the date the first one wrote.
    if (
      expectedDueDate !== undefined &&
      expectedDueDate !== current.nextDueDate
    ) {
      throw new ApiError("conflict", "這個項目的到期日已經變更，請重新確認");
    }
    const next = nextDueAfterCompletion(current, completedOn);

    const [log] = await tx
      .insert(maintenanceLogs)
      .values({
        itemId: current.id,
        userId,
        completedOn,
        dueBefore: current.nextDueDate,
        // A completed one-time item keeps its due date but has no next one.
        dueAfter: next.lifecycle === "completed" ? null : next.nextDueDate,
        anchorDayBefore: current.anchorDay,
        // The default now() is when the transaction began, which can be
        // before it waited for the row lock. The clock at this point, with
        // the lock held, orders an item's logs by when they really happened,
        // which "the latest completion" depends on.
        createdAt: sql`clock_timestamp()`,
      })
      .returning();
    if (!log) throw new Error("Inserting the completion log returned no row");

    const item = await updateReminderRow(tx, current, next);
    return { item, log };
  });
}
