// Shared types of the date engine. Type-only imports from the Drizzle schema
// keep the enums defined in one place; they are erased at compile time, so
// client bundles that use the engine never pull in drizzle-orm.
import type { intervalUnit, maintenanceItems } from "@/db/schema";

/**
 * A calendar day as "YYYY-MM-DD", with no time and no timezone.
 * The same format Postgres `date` columns return in Drizzle's string mode.
 */
export type CalendarDay = string;

/** A calendar day split into numbers. `month` is 1–12, not 0–11. */
export interface DayParts {
  year: number;
  month: number;
  day: number;
}

export type IntervalUnit = (typeof intervalUnit.enumValues)[number];

type MaintenanceItem = typeof maintenanceItems.$inferSelect;

/** The fields of a reminder that the date engine reads. */
export type DateEngineItem = Pick<
  MaintenanceItem,
  | "kind"
  | "recurrenceMode"
  | "intervalValue"
  | "intervalUnit"
  | "nextDueDate"
  | "anchorDay"
  | "leadDays"
  | "lifecycle"
  | "emailEnabled"
>;
