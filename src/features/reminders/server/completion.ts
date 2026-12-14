import "server-only";

import { sql } from "drizzle-orm";

import { maintenanceLogs } from "@/db/schema";
import { ApiError } from "@/lib/api/http";
import {
  canComplete,
  nextDueAfterCompletion,
  type CalendarDay,
} from "@/lib/date";

import { changeReminder, updateReminderRow } from "./queries";

/**
 * Completes the user's reminder on `completedOn` (already checked not to be
 * in the future): adds a log row and moves the item on, in one transaction.
 *
 * Throws a 404 for a missing or someone else's item, and a 409 for an item
 * that cannot be completed now.
 */
export function completeReminder(
  userId: string,
  id: string,
  completedOn: CalendarDay,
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
