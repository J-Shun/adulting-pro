// Test-only helpers to set up and inspect reminders without going through
// the route under test.
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { maintenanceItems, maintenanceLogs } from "@/db/schema";
import {
  createReminderSchema,
  type CreateReminderInput,
} from "@/features/reminders/schemas";
import { createReminder } from "@/features/reminders/server/queries";

import type { TestUser } from "./test-users";

/** Creates an item for `user`, with the defaults POST would apply. */
export function itemOf(user: TestUser, input: CreateReminderInput) {
  return createReminder(user.id, createReminderSchema.parse(input));
}

/** The item as stored, or undefined once deleted. */
export async function storedItem(id: string) {
  const [row] = await db
    .select()
    .from(maintenanceItems)
    .where(eq(maintenanceItems.id, id));
  return row;
}

/** The item's completion logs, oldest first. */
export function storedLogs(itemId: string) {
  return db
    .select()
    .from(maintenanceLogs)
    .where(eq(maintenanceLogs.itemId, itemId))
    .orderBy(asc(maintenanceLogs.createdAt));
}
