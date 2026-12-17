// Shared types of the date engine. Type-only imports from the Drizzle schema
// keep the enums defined in one place; they are erased at compile time, so
// client bundles that use the engine never pull in drizzle-orm.
import type {
  digestNodeKind,
  intervalUnit,
  maintenanceItems,
} from "@/db/schema";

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

/** A digest reminder point: d = N, d = 0, d = −1 or d = −8 (PRD 7). */
export type DigestNode = (typeof digestNodeKind.enumValues)[number];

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
  | "digestEnabled"
>;

/**
 * One of the 6 display statuses (PRD 5.2), computed and never stored.
 * The day counts exist only on the statuses that show them, so "due today",
 * "overdue 1 day" and similar labels can be built from the value alone.
 */
export type ItemStatus =
  | { status: "disabled" }
  | { status: "completed" }
  | { status: "needs_setup" }
  | { status: "overdue"; daysOverdue: number } // d < 0, daysOverdue = −d ≥ 1
  | { status: "due_soon"; daysLeft: number } // 0 ≤ d ≤ N
  | { status: "normal"; daysLeft: number }; // d > N
