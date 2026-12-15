// "逐項設定" (UI spec 4.1) as pure functions: which items it visits, in
// what order, and what is left to set up.
import { groupByStatus } from "./groups";
import type { ReminderDto } from "./types";

const needsSetup = (item: ReminderDto) => item.status.status === "needs_setup";

/**
 * The items to visit, fixed when the walkthrough starts: every item that
 * needs setting up, in the order of the dashboard's "待設定" section.
 */
export function walkthroughIds(items: ReminderDto[]): string[] {
  const section = groupByStatus(items.filter(needsSetup))[0];
  return section?.items.map(({ id }) => id) ?? [];
}

/**
 * The first position from `from` on whose item still needs setting up, or
 * null when none is left. Items deleted, disabled or set up elsewhere since
 * the start are passed over, so the progress number jumps.
 */
export function nextStop(
  ids: readonly string[],
  from: number,
  items: ReminderDto[],
): number | null {
  for (let index = Math.max(from, 0); index < ids.length; index++) {
    const item = items.find(({ id }) => id === ids[index]);
    if (item !== undefined && needsSetup(item)) return index;
  }
  return null;
}

/** How many of `ids` still need setting up; deleted ones do not count. */
export function stillNeedingSetup(
  ids: readonly string[],
  items: ReminderDto[],
): number {
  const wanted = new Set(ids);
  return items.filter((item) => wanted.has(item.id) && needsSetup(item)).length;
}

/** How many items need setting up in all. */
export function needingSetup(items: ReminderDto[]): number {
  return items.filter(needsSetup).length;
}
