import "server-only";

import type { maintenanceItems } from "@/db/schema";
import { ApiError, parseWith } from "@/lib/api/http";

import {
  reminderValuesSchema,
  type ReminderPatch,
  type ReminderValues,
} from "../schemas";
import { anchorDayFor } from "./queries";

type MaintenanceItem = typeof maintenanceItems.$inferSelect;

/** The user-editable fields of a stored item. */
function valuesOf(
  item: MaintenanceItem,
): Record<keyof ReminderValues, unknown> {
  return {
    title: item.title,
    category: item.category,
    note: item.note,
    kind: item.kind,
    recurrenceMode: item.recurrenceMode,
    intervalValue: item.intervalValue,
    intervalUnit: item.intervalUnit,
    nextDueDate: item.nextDueDate,
    leadDays: item.leadDays,
    digestEnabled: item.digestEnabled,
  };
}

/**
 * The columns to write when `patch` is applied to `current`.
 *
 * The patch is merged into the stored item and the result must pass the
 * same rules as a new item, so a change to one field cannot leave another
 * inconsistent (such as turning a recurring item one-time but keeping its
 * interval). Throws a 422 ApiError when it does not.
 *
 * A completed item cannot change kind: only one-time items can be
 * "completed", so as a recurring item it would look due again while refusing
 * to be completed. Throws a 409 asking to reopen it first.
 *
 * The anchor day is reset only when the due date or the interval actually
 * changes (PRD 5.3). A form that sends every field back unchanged must not
 * reset it: an item anchored on the 31st and now due Jun 30 would otherwise
 * be re-anchored on the 30th by an edit to its note.
 */
export function applyReminderPatch(
  current: MaintenanceItem,
  patch: ReminderPatch,
): ReminderValues & { anchorDay: number | null } {
  // Before the field rules, so the user hears about reopening first.
  if (
    current.lifecycle === "completed" &&
    patch.kind !== undefined &&
    patch.kind !== current.kind
  ) {
    throw new ApiError(
      "conflict",
      "這個項目已完成，請先重新開啟，再改成週期提醒",
    );
  }

  const values = parseWith(reminderValuesSchema, {
    ...valuesOf(current),
    ...patch,
  });

  const scheduleChanged =
    values.nextDueDate !== current.nextDueDate ||
    values.intervalValue !== current.intervalValue ||
    values.intervalUnit !== current.intervalUnit;

  return {
    ...values,
    anchorDay: scheduleChanged
      ? anchorDayFor(values.nextDueDate)
      : current.anchorDay,
  };
}
