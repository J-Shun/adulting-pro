import { computeStatus, effectiveLeadDays } from "./status";
import type { CalendarDay, DateEngineItem, DigestNode } from "./types";

type NodeInput = Pick<
  DateEngineItem,
  | "kind"
  | "lifecycle"
  | "intervalValue"
  | "intervalUnit"
  | "nextDueDate"
  | "leadDays"
  | "emailEnabled"
>;

/**
 * The digest node this item hits on `today`, or null (PRD 7).
 *
 * With d = due date − today and N = effectiveLeadDays:
 *   lead       d = N, only when N ≥ 1 (an item set to "on the day" gets no
 *              advance notice, just the due-day one)
 *   due        d = 0
 *   overdue_1  d = −1
 *   overdue_8  d = −8; after that the digest stops (the app still shows it)
 *
 * The values of d differ, so at most one node can match on a given day.
 *
 * Only active items with email on and a full schedule are evaluated:
 * disabled, completed and needs-setup items never trigger. User-level rules
 * (all email paused, account being deleted) and the 3-day preview belong to
 * the digest job, not here. Missed nodes are not made up: a node is only
 * checked against the day it falls on.
 */
export function evaluateNode(
  item: NodeInput,
  today: CalendarDay,
  leadDaysDefault: number,
): DigestNode | null {
  // Computed first so invalid input throws even when the item is skipped.
  const status = computeStatus(item, today, leadDaysDefault);
  if (item.lifecycle !== "active" || !item.emailEnabled) return null;

  switch (status.status) {
    case "due_soon":
      if (status.daysLeft === 0) return "due";
      return status.daysLeft === effectiveLeadDays(item, leadDaysDefault)
        ? "lead"
        : null;
    case "overdue":
      if (status.daysOverdue === 1) return "overdue_1";
      if (status.daysOverdue === 8) return "overdue_8";
      return null;
    default:
      // normal (d > N, so never d = N) and needs_setup never trigger.
      return null;
  }
}
