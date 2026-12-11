import { diffDays, parseDay } from "./calendar-day";
import type { CalendarDay, DateEngineItem, ItemStatus } from "./types";

type LeadDaysInput = Pick<DateEngineItem, "leadDays">;

type StatusInput = Pick<
  DateEngineItem,
  | "kind"
  | "lifecycle"
  | "intervalValue"
  | "intervalUnit"
  | "nextDueDate"
  | "leadDays"
>;

/**
 * N: the item's own lead days, or the user's default when it has none.
 * Throws RangeError unless `leadDaysDefault` is a non-negative integer.
 */
export function effectiveLeadDays(
  item: LeadDaysInput,
  leadDaysDefault: number,
): number {
  if (!Number.isInteger(leadDaysDefault) || leadDaysDefault < 0) {
    throw new RangeError(
      `Default lead days must be a non-negative integer: ${leadDaysDefault}`,
    );
  }
  return item.leadDays ?? leadDaysDefault;
}

function lacksInterval(item: StatusInput): boolean {
  return (
    item.kind === "recurring" &&
    (item.intervalValue === null || item.intervalUnit === null)
  );
}

/**
 * The display status of an item on the calendar day `today` (use
 * todayInTaipei). Rules apply in priority order, first match wins (PRD 5.2):
 *
 * 1. disabled     lifecycle is "disabled"
 * 2. completed    a one-time item whose lifecycle is "completed"
 * 3. needs_setup  no due date, or a recurring item without an interval
 * 4. overdue      d < 0
 * 5. due_soon     0 ≤ d ≤ N (the due day itself included)
 * 6. normal       d > N
 *
 * where d = due date − today in calendar days and N = effectiveLeadDays.
 */
export function computeStatus(
  item: StatusInput,
  today: CalendarDay,
  leadDaysDefault: number,
): ItemStatus {
  // Validate inputs up front, so a bad "today" fails even for items whose
  // status would not need it.
  parseDay(today);
  const leadDays = effectiveLeadDays(item, leadDaysDefault);

  if (item.lifecycle === "disabled") return { status: "disabled" };
  if (item.kind === "one_time" && item.lifecycle === "completed") {
    return { status: "completed" };
  }
  // Needs setup: not enough to schedule, so no notification ever fires.
  const due = item.nextDueDate;
  if (due === null || lacksInterval(item)) return { status: "needs_setup" };

  const d = diffDays(due, today);
  if (d < 0) return { status: "overdue", daysOverdue: -d };
  if (d <= leadDays) return { status: "due_soon", daysLeft: d };
  return { status: "normal", daysLeft: d };
}
