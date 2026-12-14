// Reminders as the API returns them, for component tests.
import type { ReminderDto } from "@/features/reminders/types";

let nextId = 1;

/**
 * A set-up monthly reminder due in 30 days. `status` is not derived from the
 * other fields: override it together with them.
 */
export function reminderDto(overrides: Partial<ReminderDto> = {}): ReminderDto {
  return {
    id: `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`,
    title: "繳房租",
    category: null,
    note: null,
    kind: "recurring",
    recurrenceMode: "fixed_due_date",
    intervalValue: 1,
    intervalUnit: "month",
    nextDueDate: "2026-05-01",
    anchorDay: 1,
    leadDays: null,
    emailEnabled: true,
    lifecycle: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    status: { status: "normal", daysLeft: 30 },
    canComplete: true,
    ...overrides,
  };
}
