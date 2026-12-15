import { diffDays, parseDay } from "./calendar-day";
import type { CalendarDay, DateEngineItem, ItemStatus } from "./types";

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
 * N: the item's lead days. Every item stores its own; there is no user-level
 * default. Throws RangeError unless they are a non-negative integer.
 */
function leadDaysOf(item: StatusInput): number {
  if (!Number.isInteger(item.leadDays) || item.leadDays < 0) {
    throw new RangeError(
      `Lead days must be a non-negative integer: ${item.leadDays}`,
    );
  }
  return item.leadDays;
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
 * where d = due date − today in calendar days and N = the item's lead days.
 */
export function computeStatus(
  item: StatusInput,
  today: CalendarDay,
): ItemStatus {
  // Validate inputs up front, so a bad "today" fails even for items whose
  // status would not need it.
  parseDay(today);
  const leadDays = leadDaysOf(item);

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
