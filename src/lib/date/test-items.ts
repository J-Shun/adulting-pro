// Item builders for the date engine's tests. Test-only.
import type { DateEngineItem } from "./types";

/** An active, fully set-up monthly fixed_due_date item; override any field. */
export function recurringItem(
  overrides: Partial<DateEngineItem> = {},
): DateEngineItem {
  return {
    kind: "recurring",
    recurrenceMode: "fixed_due_date",
    intervalValue: 1,
    intervalUnit: "month",
    nextDueDate: "2026-12-11",
    anchorDay: 11,
    leadDays: null,
    lifecycle: "active",
    emailEnabled: true,
    ...overrides,
  };
}

/** An active one-time item with a due date; override any field. */
export function oneTimeItem(
  overrides: Partial<DateEngineItem> = {},
): DateEngineItem {
  return {
    kind: "one_time",
    recurrenceMode: null,
    intervalValue: null,
    intervalUnit: null,
    nextDueDate: "2026-12-11",
    anchorDay: null,
    leadDays: null,
    lifecycle: "active",
    emailEnabled: true,
    ...overrides,
  };
}
