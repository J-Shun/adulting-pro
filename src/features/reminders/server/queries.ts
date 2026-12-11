// Database access for reminders. Every function takes the signed-in user's
// id and puts it in the WHERE clause (or the inserted row), so ownership is
// part of each query rather than a separate check that could be forgotten.
import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { maintenanceItems } from "@/db/schema";
import { notFound } from "@/lib/api/http";
import { anchorFromDate, type CalendarDay } from "@/lib/date";

import type { ReminderValues } from "../schemas";

type MaintenanceItem = typeof maintenanceItems.$inferSelect;
type Lifecycle = MaintenanceItem["lifecycle"];

/** A transaction handle, as db.transaction passes it to its callback. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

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

/** The user's reminder with this id. Throws a 404 if they have none. */
export async function getReminder(
  userId: string,
  id: string,
): Promise<MaintenanceItem> {
  const [row] = await db
    .select()
    .from(maintenanceItems)
    .where(
      and(eq(maintenanceItems.id, id), eq(maintenanceItems.userId, userId)),
    );
  if (!row) throw notFound();
  return row;
}

/**
 * Runs `change` in a transaction, holding a row lock on the user's reminder,
 * and returns the item as `change` leaves it.
 *
 * SELECT … FOR UPDATE makes a second request on the same item (a double
 * click, two tabs) wait until this one commits, then read the new state, so
 * two read-then-write requests cannot both act on the same old values.
 * Throws a 404 for a missing or someone else's item. Anything `change`
 * throws rolls back everything it wrote.
 */
export async function changeReminder(
  userId: string,
  id: string,
  change: (current: MaintenanceItem, tx: Tx) => Promise<MaintenanceItem>,
): Promise<MaintenanceItem> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(maintenanceItems)
      .where(
        and(eq(maintenanceItems.id, id), eq(maintenanceItems.userId, userId)),
      )
      .for("update");
    if (!current) throw notFound();
    return change(current, tx);
  });
}

/** Writes `set` to an item already locked by changeReminder. */
export async function updateReminderRow(
  tx: Tx,
  current: MaintenanceItem,
  set: Partial<typeof maintenanceItems.$inferInsert>,
): Promise<MaintenanceItem> {
  const [row] = await tx
    .update(maintenanceItems)
    .set(set)
    .where(eq(maintenanceItems.id, current.id))
    .returning();
  if (!row) throw new Error("Updating a locked reminder returned no row");
  return row;
}

/**
 * Deletes the user's reminder. Its completion logs and digest nodes go with
 * it (ON DELETE CASCADE). Throws a 404 for a missing or someone else's item.
 */
export async function deleteReminder(userId: string, id: string) {
  const deleted = await db
    .delete(maintenanceItems)
    .where(
      and(eq(maintenanceItems.id, id), eq(maintenanceItems.userId, userId)),
    )
    .returning({ id: maintenanceItems.id });
  if (deleted.length === 0) throw notFound();
}
