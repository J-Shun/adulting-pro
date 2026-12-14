// The sections of the dashboard list (UI spec 4.1), as a pure function.
import type { ItemStatus } from "@/lib/date";

import type { ReminderDto } from "./types";

type Status = ItemStatus["status"];

// What needs the user most comes first. The last two are hidden by the
// default filter.
const GROUP_ORDER: readonly Status[] = [
  "needs_setup",
  "overdue",
  "due_soon",
  "normal",
  "completed",
  "disabled",
];

export interface ReminderGroup {
  status: Status;
  items: ReminderDto[];
}

// "YYYY-MM-DD" sorts correctly as text, and "" puts undated items first.
function byDueDate(a: ReminderDto, b: ReminderDto): number {
  const [dayA, dayB] = [a.nextDueDate ?? "", b.nextDueDate ?? ""];
  return dayA < dayB ? -1 : dayA > dayB ? 1 : 0;
}

/** Splits reminders by status, nearest due date first, without empty groups. */
export function groupByStatus(items: ReminderDto[]): ReminderGroup[] {
  return GROUP_ORDER.map((status) => ({
    status,
    items: items
      .filter((item) => item.status.status === status)
      .sort(byDueDate),
  })).filter((group) => group.items.length > 0);
}
