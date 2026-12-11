import { addPeriod, anchorFromDate } from "./add-period";
import { parseDay } from "./calendar-day";
import type { CalendarDay, DateEngineItem, IntervalUnit } from "./types";

type CompletionInput = Pick<
  DateEngineItem,
  | "kind"
  | "lifecycle"
  | "recurrenceMode"
  | "intervalValue"
  | "intervalUnit"
  | "nextDueDate"
  | "anchorDay"
>;

/** The item fields to write after a completion. */
export interface CompletionResult {
  lifecycle: "active" | "completed";
  nextDueDate: CalendarDay | null;
  anchorDay: number | null;
}

/** Thrown when an item may not be completed (see canComplete). */
export class NotCompletableError extends Error {
  override name = "NotCompletableError";
}

// How a completable item moves on. Each variant carries exactly the fields it
// needs, already checked for null, so the code using it needs no assertions.
type CompletionPlan =
  | { type: "close"; nextDueDate: CalendarDay }
  | {
      type: "from_due_date";
      nextDueDate: CalendarDay;
      value: number;
      unit: IntervalUnit;
    }
  | { type: "from_completion"; value: number; unit: IntervalUnit };

// The single place that decides whether and how an item can be completed
// (PRD 5.4). Returns null when it cannot.
function planCompletion(item: CompletionInput): CompletionPlan | null {
  const { nextDueDate, intervalValue: value, intervalUnit: unit } = item;
  if (item.lifecycle !== "active") return null;

  if (item.kind === "one_time") {
    return nextDueDate === null ? null : { type: "close", nextDueDate };
  }

  // A recurring item without a full interval is "needs setup".
  if (value === null || unit === null) return null;

  if (item.recurrenceMode === "completion_based") {
    // The one exception: the date may be missing, since the completion
    // date becomes the base.
    return { type: "from_completion", value, unit };
  }
  if (item.recurrenceMode === "fixed_due_date" && nextDueDate !== null) {
    return { type: "from_due_date", nextDueDate, value, unit };
  }
  return null;
}

/**
 * Whether the "complete" button works for this item.
 *
 * Only active items can be completed. A "needs setup" item (no due date, or a
 * recurring item without a full interval) cannot, with one exception: a
 * completion_based item that has an interval but no date.
 */
export function canComplete(item: CompletionInput): boolean {
  return planCompletion(item) !== null;
}

/**
 * What an item becomes when completed on `completedOn`.
 *
 * - one_time: lifecycle becomes "completed"; the due date stays as it was and
 *   no next date is scheduled.
 * - fixed_due_date: the old due date plus one interval, whatever day it was
 *   completed. Late completion never skips a period (rent due Mar 1 paid on
 *   Apr 10 is next due Apr 1). The anchor is kept.
 * - completion_based: the completion date plus one interval, and the
 *   completion date's day becomes the new anchor.
 *
 * `completedOn` must not be in the future; that check needs "today" and is
 * done by the API's input validation. Throws NotCompletableError when
 * canComplete is false, and RangeError for an invalid `completedOn`.
 */
export function nextDueAfterCompletion(
  item: CompletionInput,
  completedOn: CalendarDay,
): CompletionResult {
  parseDay(completedOn);
  const plan = planCompletion(item);
  if (plan === null) {
    throw new NotCompletableError("This item cannot be completed yet");
  }

  switch (plan.type) {
    case "close":
      return {
        lifecycle: "completed",
        nextDueDate: plan.nextDueDate,
        anchorDay: item.anchorDay,
      };
    case "from_due_date": {
      // Rows created before anchors were tracked fall back to the due day.
      const anchorDay = item.anchorDay ?? anchorFromDate(plan.nextDueDate);
      return {
        lifecycle: "active",
        nextDueDate: addPeriod(
          plan.nextDueDate,
          plan.value,
          plan.unit,
          anchorDay,
        ),
        anchorDay,
      };
    }
    case "from_completion": {
      const anchorDay = anchorFromDate(completedOn);
      return {
        lifecycle: "active",
        nextDueDate: addPeriod(completedOn, plan.value, plan.unit, anchorDay),
        anchorDay,
      };
    }
  }
}
