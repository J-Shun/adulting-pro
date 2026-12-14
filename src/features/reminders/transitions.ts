// What completing or undoing does to a reminder, as pure functions on top of
// the date engine. The server uses completionResult to write the change; the
// browser uses the rest to show it at once (optimistic update) and to preview
// it, so what the user sees and what gets stored come from one place.
import {
  anchorFromDate,
  canComplete,
  computeStatus,
  nextDueAfterCompletion,
  type CalendarDay,
  type CompletionResult,
  type DateEngineItem,
} from "@/lib/date";

import type { Completion } from "./schemas";
import type { ReminderDto, ReminderLogDto } from "./types";

/**
 * Whether the user may replace the next due date a completion leads to: only
 * when counting from the old due date lands on a day that has passed too
 * (UI spec 4.2).
 */
export function canReplaceNextDue(
  item: DateEngineItem,
  next: Pick<ReminderDto, "lifecycle" | "nextDueDate">,
  today: CalendarDay,
): boolean {
  return (
    item.recurrenceMode === "fixed_due_date" &&
    next.lifecycle === "active" &&
    next.nextDueDate !== null &&
    next.nextDueDate < today
  );
}

/** Why `nextDueDate` cannot replace the computed date, or null if it can. */
export function nextDueProblem(
  item: DateEngineItem,
  next: Pick<ReminderDto, "lifecycle" | "nextDueDate">,
  nextDueDate: CalendarDay,
  today: CalendarDay,
): string | null {
  if (!canReplaceNextDue(item, next, today)) {
    return "只有下一期仍逾期時，才能修改下一次到期日";
  }
  // Otherwise the period just completed would be due again.
  return item.nextDueDate !== null && nextDueDate <= item.nextDueDate
    ? "下一次到期日要晚於這次的到期日"
    : null;
}

/**
 * nextDueAfterCompletion, with the next due date replaced by the user's own
 * if there is one. As with any manual change of the date, it becomes the new
 * anchor; confirming the computed date keeps the old one (PRD 5.3).
 */
export function completionResult(
  item: DateEngineItem,
  { completedOn, nextDueDate }: Pick<Completion, "completedOn" | "nextDueDate">,
): CompletionResult {
  const next = nextDueAfterCompletion(item, completedOn);
  if (nextDueDate === undefined || nextDueDate === next.nextDueDate) {
    return next;
  }
  return { ...next, nextDueDate, anchorDay: anchorFromDate(nextDueDate) };
}

// The fields the API computes on every read have to follow the change.
function withChange(
  item: ReminderDto,
  change: Partial<CompletionResult>,
  today: CalendarDay,
  leadDaysDefault: number,
): ReminderDto {
  const changed = { ...item, ...change };
  return {
    ...changed,
    status: computeStatus(changed, today, leadDaysDefault),
    canComplete: canComplete(changed),
  };
}

/** The reminder after a completion. Only for items with `canComplete`. */
export function completeItem(
  item: ReminderDto,
  completion: Pick<Completion, "completedOn" | "nextDueDate">,
  today: CalendarDay,
  leadDaysDefault: number,
): ReminderDto {
  return withChange(
    item,
    completionResult(item, completion),
    today,
    leadDaysDefault,
  );
}

/**
 * The reminder after undoing its latest completion `log`. The old anchor day
 * is not in the log the client gets; the server's answer brings it.
 */
export function undoItem(
  item: ReminderDto,
  log: Pick<ReminderLogDto, "dueBefore">,
  today: CalendarDay,
  leadDaysDefault: number,
): ReminderDto {
  return withChange(
    item,
    { lifecycle: "active", nextDueDate: log.dueBefore },
    today,
    leadDaysDefault,
  );
}
