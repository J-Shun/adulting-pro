// The shape of the template files in src/content/templates. The files are
// written by hand, so the rules here are the ones a person could get wrong.
import { z } from "zod";

import {
  calendarDaySchema,
  INTERVAL_MAX,
  INTERVAL_UNITS,
  LEAD_DAYS_OPTIONS,
  RECURRENCE_MODES,
  TITLE_MAX,
} from "@/features/reminders/schemas";

/**
 * The categories templates use, in display order. Sorted by what the user
 * has to do: pay or file, versus renew something that expires. Reminders
 * themselves keep a free-text category.
 */
export const TEMPLATE_CATEGORIES = [
  "繳費與稅務",
  "證件與卡片",
  "租屋",
  "健康",
  "車輛",
  "寵物",
  "居家",
] as const;

/** Ids of templates, packs and questions: "car-inspection". */
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: "Use lower-case-with-dashes" });

const text = z.string().trim().min(1);

const sourceSchema = z.strictObject({
  name: text,
  url: z.url({ protocol: /^https$/ }),
});

const scheduleSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("one_time") }),
  z.strictObject({
    kind: z.literal("recurring"),
    recurrenceMode: z.enum(RECURRENCE_MODES),
    // Null when it differs from person to person, such as an insurance
    // premium. Written out, so leaving it out by mistake is an error.
    interval: z
      .strictObject({ value: z.int().min(1), unit: z.enum(INTERVAL_UNITS) })
      .refine(({ value, unit }) => value <= INTERVAL_MAX[unit], {
        error: "Interval is above the limit for its unit",
      })
      .nullable(),
    // Only for a date that is the same for everyone. Personal dates are
    // never guessed (US-22-AC5).
    firstDue: z
      .strictObject({
        month: z.int().min(1).max(12),
        day: z.int().min(1).max(31),
      })
      .optional(),
  }),
]);

/**
 * The income tax filing period of one year, as announced for that year.
 * Reminders due in any other year say the period is not verified yet
 * (US-13-AC2).
 */
const taxFilingSchema = z
  .strictObject({
    start: calendarDaySchema,
    end: calendarDaySchema,
    source: sourceSchema,
  })
  .refine(
    ({ start, end }) => start < end && start.slice(0, 4) === end.slice(0, 4),
    { error: "The filing period must start and end in the same year" },
  );

export const templateSchema = z
  .strictObject({
    id: slugSchema,
    title: text.max(TITLE_MAX),
    category: z.enum(TEMPLATE_CATEGORIES),
    schedule: scheduleSchema,
    // Every template sets its own lead days, which the reminder keeps instead
    // of the 1-week default of a new one (US-24-AC5).
    leadDays: z.literal(LEAD_DAYS_OPTIONS),
    basis: text,
    taxFiling: taxFilingSchema.optional(),
    sources: z.array(sourceSchema),
    verifiedAt: calendarDaySchema,
  })
  .superRefine(({ schedule, sources, taxFiling }, ctx) => {
    if (schedule.kind === "recurring") {
      if (schedule.interval !== null && sources.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["sources"],
          message: "A preset interval must cite a source",
        });
      }
      if (schedule.interval === null && schedule.firstDue) {
        ctx.addIssue({
          code: "custom",
          path: ["schedule", "firstDue"],
          message: "A first due date needs an interval",
        });
      }
    }
    if (taxFiling && !(schedule.kind === "recurring" && schedule.firstDue)) {
      ctx.addIssue({
        code: "custom",
        path: ["taxFiling"],
        message: "The filing year comes from schedule.firstDue",
      });
    }
  });

export type Template = z.output<typeof templateSchema>;

/** The shape of the pack files in src/content/packs. */
export const packSchema = z
  .strictObject({
    id: slugSchema,
    name: text,
    summary: text,
    // Yes/no questions, asked in this order.
    questions: z.array(z.strictObject({ id: slugSchema, text })),
    // Listed in this order on the confirmation screen.
    templates: z
      .array(
        z.strictObject({
          templateId: slugSchema,
          // The question that must be answered "yes"; null shows it always.
          showWhen: slugSchema.nullable(),
          checked: z.boolean(),
          reason: text,
        }),
      )
      .min(1),
  })
  .superRefine(({ questions, templates }, ctx) => {
    const questionIds = questions.map(({ id }) => id);
    const reportRepeats = (
      field: "questions" | "templates",
      ids: string[],
    ): void => {
      ids.forEach((id, index) => {
        if (ids.indexOf(id) === index) return;
        ctx.addIssue({
          code: "custom",
          path: [field, index],
          message: `"${id}" is listed twice`,
        });
      });
    };
    reportRepeats("questions", questionIds);
    reportRepeats(
      "templates",
      templates.map(({ templateId }) => templateId),
    );

    templates.forEach(({ showWhen }, index) => {
      if (showWhen === null || questionIds.includes(showWhen)) return;
      ctx.addIssue({
        code: "custom",
        path: ["templates", index, "showWhen"],
        message: `There is no question "${showWhen}"`,
      });
    });
    questionIds.forEach((id, index) => {
      if (templates.some(({ showWhen }) => showWhen === id)) return;
      ctx.addIssue({
        code: "custom",
        path: ["questions", index],
        message: `No template depends on the answer to "${id}"`,
      });
    });
  });

export type Pack = z.output<typeof packSchema>;
