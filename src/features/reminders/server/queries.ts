// Database access for reminders. Every function takes the signed-in user's
// id and puts it in the WHERE clause (or the inserted row), so ownership is
// part of each query rather than a separate check that could be forgotten.
import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { maintenanceItems } from "@/db/schema";
import { anchorFromDate, type CalendarDay } from "@/lib/date";

import type { ReminderValues } from "../schemas";

type MaintenanceItem = typeof maintenanceItems.$inferSelect;
type Lifecycle = MaintenanceItem["lifecycle"];

/**
 * The anchor day for a due date the user has just set (PRD 5.3): the day of
 * that date, or none without a date. Used on create and whenever the user
 * changes the date or the interval.
 */
export function anchorDayFor(nextDueDate: CalendarDay | null): number | null {
  return nextDueDate === null ? null : anchorFromDate(nextDueDate);
}

/**
 * The user's reminders, optionally of one lifecycle. Items without a date
 * ("needs setup") come first, then by due date, so the order is stable.
 */
export async function listReminders(
  userId: string,
  lifecycle?: Lifecycle,
): Promise<MaintenanceItem[]> {
  return db
    .select()
    .from(maintenanceItems)
    .where(
      and(
        eq(maintenanceItems.userId, userId),
        lifecycle ? eq(maintenanceItems.lifecycle, lifecycle) : undefined,
      ),
    )
    .orderBy(
      sql`${maintenanceItems.nextDueDate} asc nulls first`,
      asc(maintenanceItems.createdAt),
      asc(maintenanceItems.id),
    );
}

export async function createReminder(
  userId: string,
  values: ReminderValues,
): Promise<MaintenanceItem> {
  const [row] = await db
    .insert(maintenanceItems)
    .values({
      ...values,
      userId,
      anchorDay: anchorDayFor(values.nextDueDate),
    })
    .returning();
  if (!row) throw new Error("Inserting the reminder returned no row");
  return row;
}
