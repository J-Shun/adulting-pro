import "server-only";

import { ApiError } from "@/lib/api/http";
import type { CalendarDay } from "@/lib/date";

import { applyReminderPatch } from "./edit";
import { changeReminder, updateReminderRow } from "./queries";

/**
 * Pauses the user's reminder: no status but "disabled", no digest, history
 * kept. Disabling a disabled item changes nothing and succeeds.
 *
 * Throws a 404 for a missing or someone else's item, and a 409 for a
 * completed one, which has no future reminders to stop.
 */
export function disableReminder(userId: string, id: string) {
  return changeReminder(userId, id, async (current, tx) => {
    if (current.lifecycle === "completed") {
      throw new ApiError("conflict", "已完成的項目不需要停用");
    }
    if (current.lifecycle === "disabled") return current;
    return updateReminderRow(tx, current, { lifecycle: "disabled" });
  });
}

/**
 * Makes a disabled item, or a completed one-time item, active again, due on
 * the date the user has just confirmed. The date goes through the same path
 * as an edit, so confirming the date the item already had keeps its anchor
 * day and a new date resets it.
 *
 * Throws a 404 for a missing or someone else's item, a 409 for an item that
 * is already active, so a resent request cannot overwrite a later edit, and
 * a 422 for no date, unless the item was disabled without one.
 */
export function enableReminder(
  userId: string,
  id: string,
  nextDueDate: CalendarDay | null,
) {
  return changeReminder(userId, id, async (current, tx) => {
    if (current.lifecycle === "active") {
      throw new ApiError("conflict", "這個項目已經在進行中");
    }
    const hadNoDate =
      current.lifecycle === "disabled" && current.nextDueDate === null;
    if (nextDueDate === null && !hadNoDate) {
      throw new ApiError("validation_failed", "輸入內容有誤", {
        fieldErrors: { nextDueDate: ["請填寫下一次到期日"] },
      });
    }
    return updateReminderRow(tx, current, {
      ...applyReminderPatch(current, { nextDueDate }),
      lifecycle: "active",
    });
  });
}
