// What goes into today's digest, decided from the items alone. Pure
// functions: the digest job (run.ts) loads the items and applies the
// user-level rules (all email paused, account being deleted) before calling
// these, and writes the result to the database.
import {
  computeStatus,
  evaluateNode,
  type CalendarDay,
  type DateEngineItem,
  type DigestNode,
} from "@/lib/date";

/** A reminder as the digest reads it: the date engine's fields plus its id. */
export type DigestItem = DateEngineItem & { id: string };

/** A node an item hits today, as written to digest_nodes. */
export interface PlannedNode {
  itemId: string;
  dueDate: CalendarDay;
  node: DigestNode;
}

/** How far ahead the "due in the next 3 days" preview looks (PRD 7). */
export const PREVIEW_DAYS = 3;

/**
 * The nodes the items hit on `today`, at most one per item (evaluateNode
 * decides). Disabled, completed, needs-setup and email-off items hit none.
 * Only today is checked: a node that fell on an earlier day is never made
 * up.
 */
export function digestNodesFor(
  items: readonly DigestItem[],
  today: CalendarDay,
  leadDaysDefault: number,
): PlannedNode[] {
  return items.flatMap((item) => {
    const node = evaluateNode(item, today, leadDaysDefault);
    // evaluateNode returns null when there is no due date, so it is set.
    return node ? [{ itemId: item.id, dueDate: item.nextDueDate!, node }] : [];
  });
}

/**
 * The "due in the next 3 days" preview: active, email-on, fully set-up items
 * due 1 to 3 days from `today`, leaving out the ones already in today's
 * section (`excludeItemIds`). Soonest first. The preview is never written
 * as a node, so it does not stop the item's own due-day reminder.
 */
export function upcomingPreview<Item extends DigestItem>(
  items: readonly Item[],
  today: CalendarDay,
  leadDaysDefault: number,
  excludeItemIds: ReadonlySet<string>,
): Item[] {
  return items
    .filter((item) => {
      if (item.lifecycle !== "active" || !item.emailEnabled) return false;
      if (excludeItemIds.has(item.id)) return false;
      const status = computeStatus(item, today, leadDaysDefault);
      return (
        (status.status === "due_soon" || status.status === "normal") &&
        status.daysLeft >= 1 &&
        status.daysLeft <= PREVIEW_DAYS
      );
    })
    .sort((a, b) => a.nextDueDate!.localeCompare(b.nextDueDate!));
}
