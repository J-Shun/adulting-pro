// Zod schemas for the reminders API, shared by the Route Handlers and the
// reminder form. Keep this file free of server imports: client bundles load
// it. The enum value lists are repeated here instead of imported from
// src/db/schema (which would pull drizzle-orm into the browser); the type
// checks below fail the build if they drift from the database enums.
import { z } from "zod";

import type { itemKind, itemLifecycle, recurrenceMode } from "@/db/schema";
import type { CalendarDay, IntervalUnit } from "@/lib/date";

type EnumOf<T extends { enumValues: readonly string[] }> =
  T["enumValues"][number];

// Compile-time check that a value list has exactly the members of a type.
type SameMembers<A, B> = [A] extends [B]
  ? [B] extends [A]
    ? true
    : never
  : never;
const sameMembers = <A, B>(check: SameMembers<A, B>) => check;

export const ITEM_KINDS = ["one_time", "recurring"] as const;
export const RECURRENCE_MODES = ["fixed_due_date", "completion_based"] as const;
export const ITEM_LIFECYCLES = ["active", "completed", "disabled"] as const;
export const INTERVAL_UNITS = ["day", "week", "month", "year"] as const;

sameMembers<(typeof ITEM_KINDS)[number], EnumOf<typeof itemKind>>(true);
sameMembers<(typeof RECURRENCE_MODES)[number], EnumOf<typeof recurrenceMode>>(
  true,
);
sameMembers<(typeof ITEM_LIFECYCLES)[number], EnumOf<typeof itemLifecycle>>(
  true,
);
sameMembers<(typeof INTERVAL_UNITS)[number], IntervalUnit>(true);

/** The largest interval value per unit (PRD 5.1). The minimum is always 1. */
export const INTERVAL_MAX: Record<IntervalUnit, number> = {
  day: 365,
  week: 52,
  month: 24,
  year: 10,
};

export const INTERVAL_UNIT_LABELS: Record<IntervalUnit, string> = {
  day: "天",
  week: "週",
  month: "個月",
  year: "年",
};

/**
 * The lead-day choices (PRD 5.1): same day, 1 week, 2 weeks, 1 month,
 * 2, 3 and 6 months, 1 year. Every reminder stores one of them.
 */
export const LEAD_DAYS_OPTIONS = [0, 7, 14, 30, 60, 90, 180, 365] as const;

/** The lead days of a new reminder made by hand: 1 week (US-04-AC4). */
export const DEFAULT_LEAD_DAYS = 7;

export const TITLE_MAX = 100;
export const CATEGORY_MAX = 50;
export const NOTE_MAX = 1000;

// ---------------------------------------------------------------------------
// Field schemas
// ---------------------------------------------------------------------------

/** "YYYY-MM-DD" that names a real day (no Feb 30), the date engine format. */
export const calendarDaySchema = z.iso.date({
  error: "請輸入有效的日期（YYYY-MM-DD）",
});

/** A reminder id in a URL. Anything else is treated as "not found". */
export const reminderIdSchema = z.uuid();

// Optional free text: trimmed, and an empty string is stored as null so
// "cleared the field" and "never filled it in" look the same.
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label}最多 ${max} 字` })
    .nullable()
    .transform((value) => (value === "" ? null : value));

// One schema per field, without defaults. Defaults are applied only when
// creating: on an edit, a missing field must mean "unchanged", not "reset".
const reminderFields = {
  title: z
    .string()
    .trim()
    .min(1, { error: "請輸入名稱" })
    .max(TITLE_MAX, { error: `名稱最多 ${TITLE_MAX} 字` }),
  category: optionalText(CATEGORY_MAX, "分類"),
  note: optionalText(NOTE_MAX, "備註"),
  kind: z.enum(ITEM_KINDS),
  recurrenceMode: z.enum(RECURRENCE_MODES).nullable(),
  intervalValue: z.int({ error: "週期必須是整數" }).nullable(),
  intervalUnit: z.enum(INTERVAL_UNITS).nullable(),
  nextDueDate: calendarDaySchema.nullable(),
  leadDays: z.literal(LEAD_DAYS_OPTIONS, { error: "請從選項中選擇提前天數" }),
  digestEnabled: z.boolean(),
};

// ---------------------------------------------------------------------------
// The full reminder and its cross-field rules
// ---------------------------------------------------------------------------

/**
 * Every editable field of a reminder, after defaults. Both create and edit
 * end up here: create fills in defaults, edit merges the change into the
 * stored item, and either result must pass these rules.
 */
export const reminderValuesSchema = z
  .strictObject(reminderFields)
  .superRefine((value, ctx) => {
    if (value.kind === "one_time") {
      // A one-time item has no schedule. Reject leftovers instead of
      // silently dropping them, so the form shows what is wrong.
      for (const field of [
        "recurrenceMode",
        "intervalValue",
        "intervalUnit",
      ] as const) {
        if (value[field] !== null) {
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: "單次項目不能設定週期",
          });
        }
      }
      return;
    }

    if (value.recurrenceMode === null) {
      ctx.addIssue({
        code: "custom",
        path: ["recurrenceMode"],
        message: "請選擇週期基準",
      });
    }

    // The interval may be missing as a whole ("needs setup", US-04-AC5) but
    // not by half.
    const { intervalValue, intervalUnit } = value;
    if (intervalValue === null && intervalUnit !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["intervalValue"],
        message: "請輸入週期數值",
      });
    }
    if (intervalValue !== null && intervalUnit === null) {
      ctx.addIssue({
        code: "custom",
        path: ["intervalUnit"],
        message: "請選擇週期單位",
      });
    }
    if (intervalValue !== null && intervalUnit !== null) {
      const max = INTERVAL_MAX[intervalUnit];
      if (intervalValue < 1 || intervalValue > max) {
        ctx.addIssue({
          code: "custom",
          path: ["intervalValue"],
          message: `每 N ${INTERVAL_UNIT_LABELS[intervalUnit]}的 N 需介於 1–${max}`,
        });
      }
    }
  });

export type ReminderValues = z.output<typeof reminderValuesSchema>;

// ---------------------------------------------------------------------------
// Request bodies
// ---------------------------------------------------------------------------

/**
 * POST /api/reminders. Only the title is required (US-04-AC1): the item is
 * one-time unless told otherwise, and a recurring item without a mode uses
 * fixed_due_date.
 */
export const createReminderSchema = z
  .strictObject({
    ...reminderFields,
    kind: reminderFields.kind.optional(),
    category: reminderFields.category.optional(),
    note: reminderFields.note.optional(),
    recurrenceMode: reminderFields.recurrenceMode.optional(),
    intervalValue: reminderFields.intervalValue.optional(),
    intervalUnit: reminderFields.intervalUnit.optional(),
    nextDueDate: reminderFields.nextDueDate.optional(),
    leadDays: reminderFields.leadDays.optional(),
    digestEnabled: reminderFields.digestEnabled.optional(),
  })
  .transform((input) => {
    const kind = input.kind ?? "one_time";
    return {
      title: input.title,
      category: input.category ?? null,
      note: input.note ?? null,
      kind,
      recurrenceMode:
        input.recurrenceMode === undefined && kind === "recurring"
          ? "fixed_due_date"
          : (input.recurrenceMode ?? null),
      intervalValue: input.intervalValue ?? null,
      intervalUnit: input.intervalUnit ?? null,
      nextDueDate: input.nextDueDate ?? null,
      leadDays: input.leadDays ?? DEFAULT_LEAD_DAYS,
      digestEnabled: input.digestEnabled ?? true,
    };
  })
  .pipe(reminderValuesSchema);

export type CreateReminderInput = z.input<typeof createReminderSchema>;

/**
 * PATCH /api/reminders/[id]: any subset of the fields. The cross-field rules
 * run on the merged result (reminderValuesSchema), on the server.
 */
export const updateReminderSchema = z.strictObject(reminderFields).partial();

export type UpdateReminderInput = z.input<typeof updateReminderSchema>;
export type ReminderPatch = z.output<typeof updateReminderSchema>;

/**
 * POST /api/reminders/[id]/complete. The completion date defaults to today
 * and may be in the past, never in the future (US-07-AC1). "Today" is an
 * argument so the server and the client both pass todayInTaipei().
 *
 * `expectedDueDate` is the due date the user saw when they pressed the
 * button (null for an item without one). When given, the completion only
 * goes through if the item still has it, so a double click or a resent
 * request cannot complete a second period. Left out, nothing is compared.
 *
 * `nextDueDate` replaces the computed next due date. The server takes it only
 * when that date has passed too (canReplaceNextDue).
 */
export function completeReminderSchemaFor(today: CalendarDay) {
  return z
    .strictObject({
      completedOn: calendarDaySchema.optional(),
      expectedDueDate: calendarDaySchema.nullable().optional(),
      nextDueDate: calendarDaySchema.optional(),
    })
    .transform((input) => ({
      ...input,
      completedOn: input.completedOn ?? today,
    }))
    .refine(({ completedOn }) => completedOn <= today, {
      path: ["completedOn"],
      error: "完成日不能是未來的日期",
    });
}

export type CompleteReminderInput = z.input<
  ReturnType<typeof completeReminderSchemaFor>
>;
export type Completion = z.output<ReturnType<typeof completeReminderSchemaFor>>;

/**
 * POST /api/reminders/[id]/undo. The client names the completion it wants
 * to undo, so a repeated request cannot undo an older one as well.
 */
export const undoCompletionSchema = z.strictObject({ logId: z.uuid() });

export type UndoCompletionInput = z.input<typeof undoCompletionSchema>;

/**
 * POST /api/reminders/[id]/enable: re-enabling a disabled item or reopening
 * a completed one-time item. The next due date must be confirmed
 * (US-08-AC3, US-09-AC2). Null confirms that a disabled item still has none,
 * which is how disabling an item that needs setup is undone (US-09-AC4); the
 * server refuses it for any other item.
 */
export const enableReminderSchema = z.strictObject({
  nextDueDate: calendarDaySchema.nullable(),
});

export type EnableReminderInput = z.input<typeof enableReminderSchema>;

/** GET /api/reminders query string. */
export const listRemindersQuerySchema = z.strictObject({
  lifecycle: z.enum(ITEM_LIFECYCLES).optional(),
});
