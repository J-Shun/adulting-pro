import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { maintenanceLogs, type maintenanceItems } from "@/db/schema";
import { ApiError } from "@/lib/api/http";
import { canComplete, todayInTaipei, type CalendarDay } from "@/lib/date";

import type { Completion } from "../schemas";
import { canReplaceNextDue, completionResult } from "../transitions";
import { changeReminder, updateReminderRow, type Tx } from "./queries";

type MaintenanceItem = typeof maintenanceItems.$inferSelect;
type MaintenanceLog = typeof maintenanceLogs.$inferSelect;

/**
 * Completes the user's reminder on `completedOn` (already checked not to be
 * in the future): adds a log row and moves the item on, in one transaction.
 *
 * Throws a 404 for a missing or someone else's item, a 409 for an item that
 * cannot be completed now or whose due date is no longer the expected one
 * (see completeReminderSchemaFor), and a 422 for a `nextDueDate` that is not
 * allowed.
 */
export function completeReminder(
  userId: string,
  id: string,
  { completedOn, expectedDueDate, nextDueDate }: Completion,
  today: CalendarDay = todayInTaipei(),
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
    const computed = completionResult(current, { completedOn });
    if (nextDueDate !== undefined) {
      const problem = !canReplaceNextDue(current, computed, today)
        ? "只有下一期仍逾期時，才能修改下一次到期日"
        : current.nextDueDate !== null && nextDueDate <= current.nextDueDate
          ? "下一次到期日要晚於這次的到期日"
          : null;
      if (problem !== null) {
        throw new ApiError("validation_failed", "輸入內容有誤", {
          fieldErrors: { nextDueDate: [problem] },
        });
      }
    }
    const next = completionResult(current, { completedOn, nextDueDate });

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

/**
 * The item's completions, latest first. That is the order they were entered
 * in, not their completion dates: undo takes back the last thing the user
 * did, which may have been filling in an older date.
 */
function logsOf(item: MaintenanceItem, executor: Tx | typeof db) {
  return executor
    .select()
    .from(maintenanceLogs)
    .where(
      and(
        eq(maintenanceLogs.itemId, item.id),
        eq(maintenanceLogs.userId, item.userId),
      ),
    )
    .orderBy(desc(maintenanceLogs.createdAt), desc(maintenanceLogs.id));
}

/** The item's whole completion history, latest first. */
export async function listLogs(
  item: MaintenanceItem,
): Promise<MaintenanceLog[]> {
  return logsOf(item, db);
}

/** The item's most recent completion, or null if it was never completed. */
export async function latestLogOf(
  item: MaintenanceItem,
  executor: Tx | typeof db = db,
): Promise<MaintenanceLog | null> {
  const [log] = await logsOf(item, executor).limit(1);
  return log ?? null;
}

/**
 * Whether the item is still as its latest completion left it. Edits,
 * disabling and reopening write no log, so this is how undo notices them:
 * writing the old date back would silently discard such a change.
 */
export function canUndo(
  item: MaintenanceItem,
  latestLog: MaintenanceLog | null,
): boolean {
  if (latestLog === null) return false;
  // No next due date means a one-time item was completed: it was closed and
  // kept the due date it had.
  return latestLog.dueAfter === null
    ? item.lifecycle === "completed" && item.nextDueDate === latestLog.dueBefore
    : item.lifecycle === "active" && item.nextDueDate === latestLog.dueAfter;
}

/**
 * Undoes the completion `logId`: deletes its log and puts back the due date
 * and anchor day it replaced, in one transaction.
 *
 * Throws a 404 for a missing or someone else's item, and a 409 when `logId`
 * is not the latest completion or the item has changed since (canUndo).
 */
export function undoCompletion(userId: string, id: string, logId: string) {
  return changeReminder(userId, id, async (current, tx) => {
    const log = await latestLogOf(current, tx);
    if (log?.id !== logId) {
      throw new ApiError("conflict", "只能復原最近一次的完成紀錄");
    }
    if (!canUndo(current, log)) {
      throw new ApiError("conflict", "這個項目在完成後已經變更，無法復原");
    }

    await tx.delete(maintenanceLogs).where(eq(maintenanceLogs.id, log.id));
    return updateReminderRow(tx, current, {
      // Only active items can be completed, so that is what it was before.
      lifecycle: "active",
      nextDueDate: log.dueBefore,
      anchorDay: log.anchorDayBefore,
    });
  });
}
