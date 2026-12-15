// The reminder form as data, without any UI: what its inputs hold, and how
// that becomes the values the API takes. Every rule about reminders comes
// from ./schemas; this file converts, and only adds the checks for
// "last completed on", a field that exists in the form alone.
import { z } from "zod";

import { nextDueAfterCompletion, type CalendarDay } from "@/lib/date";

import {
  calendarDaySchema,
  completeReminderSchemaFor,
  DEFAULT_LEAD_DAYS,
  INTERVAL_MAX,
  INTERVAL_UNITS,
  ITEM_KINDS,
  RECURRENCE_MODES,
  reminderValuesSchema,
  type ReminderValues,
  type UpdateReminderInput,
} from "./schemas";
import type { ReminderDto } from "./types";

/** Text inputs and selects hold strings, with "" for "not filled in". */
const formFields = z.object({
  title: z.string(),
  category: z.string(),
  note: z.string(),
  kind: z.enum(ITEM_KINDS),
  recurrenceMode: z.enum(RECURRENCE_MODES),
  intervalValue: z.string(),
  intervalUnit: z.enum(INTERVAL_UNITS),
  // Which of the two date fields below decides the next due date.
  dueSource: z.enum(["next_due_date", "last_completed"]),
  nextDueDate: z.string(),
  lastCompletedOn: z.string(),
  leadDays: z.string(),
  emailEnabled: z.boolean(),
});

export type ReminderFormValues = z.infer<typeof formFields>;

export const EMPTY_FORM: ReminderFormValues = {
  title: "",
  category: "",
  note: "",
  kind: "one_time",
  recurrenceMode: "fixed_due_date",
  intervalValue: "",
  intervalUnit: "month",
  dueSource: "next_due_date",
  nextDueDate: "",
  lastCompletedOn: "",
  leadDays: String(DEFAULT_LEAD_DAYS),
  emailEnabled: true,
};

/**
 * The form filled in with a stored reminder, or with the values of a new one
 * (a template's, from templateToReminder).
 */
export function formValuesOf(
  item: Pick<ReminderDto, keyof ReminderValues>,
): ReminderFormValues {
  return {
    title: item.title,
    category: item.category ?? "",
    note: item.note ?? "",
    kind: item.kind,
    recurrenceMode: item.recurrenceMode ?? EMPTY_FORM.recurrenceMode,
    intervalValue: item.intervalValue?.toString() ?? "",
    intervalUnit: item.intervalUnit ?? EMPTY_FORM.intervalUnit,
    dueSource: "next_due_date",
    nextDueDate: item.nextDueDate ?? "",
    lastCompletedOn: "",
    leadDays: String(item.leadDays ?? DEFAULT_LEAD_DAYS),
    emailEnabled: item.emailEnabled,
  };
}

// NFKC turns the full-width digits of a Chinese input method ("３") into
// ordinary ones. Other text becomes NaN, which the schema rejects.
function parseInterval(text: string): number | null {
  const trimmed = text.normalize("NFKC").trim();
  return trimmed === "" ? null : Number(trimmed);
}

type DueFields = Pick<
  ReminderFormValues,
  | "kind"
  | "recurrenceMode"
  | "intervalValue"
  | "intervalUnit"
  | "dueSource"
  | "nextDueDate"
  | "lastCompletedOn"
>;

/**
 * Whether "last completed on" is in use. It stays selected, but without
 * effect, when the user switches to a schedule that does not offer it.
 */
export function usesLastCompleted(
  values: Pick<DueFields, "kind" | "recurrenceMode" | "dueSource">,
): boolean {
  return (
    values.kind === "recurring" &&
    values.recurrenceMode === "completion_based" &&
    values.dueSource === "last_completed"
  );
}

/**
 * The next due date counted from "last completed on", by the same rule that
 * applies when the item is marked as done. Null while the date or a valid
 * interval is missing, so it is safe to call on every keystroke.
 */
export function nextDueFromLastCompleted(
  values: Pick<DueFields, "intervalValue" | "intervalUnit" | "lastCompletedOn">,
): CalendarDay | null {
  const { intervalUnit, lastCompletedOn } = values;
  const intervalValue = parseInterval(values.intervalValue);
  if (
    intervalValue === null ||
    !Number.isInteger(intervalValue) ||
    intervalValue < 1 ||
    intervalValue > INTERVAL_MAX[intervalUnit] ||
    !calendarDaySchema.safeParse(lastCompletedOn).success
  ) {
    return null;
  }
  return nextDueAfterCompletion(
    {
      kind: "recurring",
      lifecycle: "active",
      recurrenceMode: "completion_based",
      intervalValue,
      intervalUnit,
      nextDueDate: null,
      anchorDay: null,
    },
    lastCompletedOn,
  ).nextDueDate;
}

function nextDueDateOf(values: ReminderFormValues): string | null {
  // Choosing "last completed on" but leaving it empty keeps the date the
  // item already had, rather than erasing it.
  if (usesLastCompleted(values) && values.lastCompletedOn !== "") {
    return nextDueFromLastCompleted(values);
  }
  return values.nextDueDate === "" ? null : values.nextDueDate;
}

/** Converts types only; the result still has to pass reminderValuesSchema. */
function toReminderValues(values: ReminderFormValues) {
  const recurring = values.kind === "recurring";
  const intervalValue = recurring ? parseInterval(values.intervalValue) : null;
  return {
    title: values.title,
    category: values.category,
    note: values.note,
    kind: values.kind,
    recurrenceMode: recurring ? values.recurrenceMode : null,
    intervalValue,
    // The unit always has a choice on screen; without a number it means
    // nothing, and the interval counts as "not set yet" (US-04-AC5).
    intervalUnit: intervalValue === null ? null : values.intervalUnit,
    nextDueDate: nextDueDateOf(values),
    leadDays: Number(values.leadDays),
    emailEnabled: values.emailEnabled,
  };
}

/**
 * Validates the form and turns it into reminder values. `today` is the
 * latest day "last completed on" may be.
 */
export function reminderFormSchemaFor(today: CalendarDay) {
  const completion = completeReminderSchemaFor(today);

  // One transform rather than a .pipe(): a pipe stops at the first stage
  // with a problem, and the user would fix one error only to see the next.
  return formFields.transform((values, ctx): ReminderValues => {
    const fromLastCompleted = usesLastCompleted(values);

    if (fromLastCompleted && values.lastCompletedOn !== "") {
      const result = completion.safeParse({
        completedOn: values.lastCompletedOn,
      });
      for (const { message } of result.error?.issues ?? []) {
        ctx.addIssue({ code: "custom", path: ["lastCompletedOn"], message });
      }
      // Without an interval the date could not be used, and would be lost.
      if (parseInterval(values.intervalValue) === null) {
        ctx.addIssue({
          code: "custom",
          path: ["intervalValue"],
          message: "請先填週期，才能用上次完成日換算",
        });
      }
    }

    const result = reminderValuesSchema.safeParse(toReminderValues(values));
    if (result.success) return result.data;
    for (const { path, message } of result.error.issues) {
      ctx.addIssue({ code: "custom", path, message });
    }
    return z.NEVER;
  });
}

/**
 * The fields of `values` that differ from `item`. An edit sends only these,
 * so a form opened before the item was completed on another device does not
 * put the old due date back when just the note was changed.
 */
export function changedFields(
  item: ReminderDto,
  values: ReminderValues,
): UpdateReminderInput {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([field, value]) => value !== item[field as keyof ReminderValues],
    ),
  );
}
