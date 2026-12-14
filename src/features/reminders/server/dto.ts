import "server-only";

import type { maintenanceItems, maintenanceLogs } from "@/db/schema";
import { canComplete, computeStatus, type CalendarDay } from "@/lib/date";

import type { ReminderDto, ReminderLogDto } from "../types";

type MaintenanceItem = typeof maintenanceItems.$inferSelect;
type MaintenanceLog = typeof maintenanceLogs.$inferSelect;

/**
 * A database row as the API returns it, with the status computed for
 * `today`. Fields are listed one by one rather than spread from the row, so
 * a column added later (or user_id) never reaches the client by accident.
 */
export function toReminderDto(
  row: MaintenanceItem,
  today: CalendarDay,
  leadDaysDefault: number,
): ReminderDto {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    note: row.note,
    kind: row.kind,
    recurrenceMode: row.recurrenceMode,
    intervalValue: row.intervalValue,
    intervalUnit: row.intervalUnit,
    nextDueDate: row.nextDueDate,
    anchorDay: row.anchorDay,
    leadDays: row.leadDays,
    emailEnabled: row.emailEnabled,
    lifecycle: row.lifecycle,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    status: computeStatus(row, today, leadDaysDefault),
    canComplete: canComplete(row),
  };
}

/** A completion log as the API returns it. */
export function toReminderLogDto(log: MaintenanceLog): ReminderLogDto {
  return {
    id: log.id,
    completedOn: log.completedOn,
    dueBefore: log.dueBefore,
    dueAfter: log.dueAfter,
  };
}
