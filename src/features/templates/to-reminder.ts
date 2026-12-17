// Turns a template into the values of a reminder. Shared by the batch API
// and by the form that is prefilled from a single template, so both produce
// the same reminder. The result is an ordinary reminder: nothing in it says
// which template it came from.
import type { ReminderValues } from "@/features/reminders/schemas";
import { nextYearlyDay, parseDay, type CalendarDay } from "@/lib/date";

import type { Template } from "./schema";

/**
 * What is left to do after creating a reminder from a template (PRD 6.2):
 * nothing, fill in the date, or fill in both the interval and the date.
 * Worked out from the schedule, so it cannot disagree with it.
 */
export type TemplateSetup = "ready" | "needs_date" | "needs_schedule";

export function templateSetup({ schedule }: Template): TemplateSetup {
  if (schedule.kind === "one_time") return "needs_date";
  if (schedule.interval === null) return "needs_schedule";
  return schedule.firstDue ? "ready" : "needs_date";
}

/** `today` (todayInTaipei) decides which year's date comes next. */
export function templateToReminder(
  template: Template,
  today: CalendarDay,
): ReminderValues {
  const { schedule } = template;
  const recurring = schedule.kind === "recurring" ? schedule : null;
  const nextDueDate = recurring?.firstDue
    ? nextYearlyDay(today, recurring.firstDue)
    : null;

  return {
    title: template.title,
    category: template.category,
    note: templateNote(template, nextDueDate),
    kind: schedule.kind,
    recurrenceMode: recurring?.recurrenceMode ?? null,
    intervalValue: recurring?.interval?.value ?? null,
    intervalUnit: recurring?.interval?.unit ?? null,
    nextDueDate,
    leadDays: template.leadDays,
    digestEnabled: true,
  };
}

const slashed = (date: CalendarDay) => date.replaceAll("-", "/");

/** Basis, sources and verification date as plain text (US-11-AC4). */
function templateNote(
  { basis, sources, taxFiling, verifiedAt }: Template,
  nextDueDate: CalendarDay | null,
): string {
  const filing =
    taxFiling && nextDueDate ? filingNote(taxFiling, nextDueDate) : null;
  const allSources = [...(filing?.sources ?? []), ...sources];

  return [
    basis,
    filing?.text,
    allSources.length > 0 &&
      [
        "資料來源：",
        ...allSources.map(({ name, url }) => `${name}\n${url}`),
      ].join("\n"),
    `查證日期：${slashed(verifiedAt)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * The note is stored once and never updated, so it names the year it is
 * about. The exact period appears only when it was verified for the year the
 * reminder is due; last year's dates are never shown as this year's
 * (US-13-AC2).
 */
function filingNote(
  taxFiling: NonNullable<Template["taxFiling"]>,
  dueDate: CalendarDay,
) {
  const { year } = parseDay(dueDate);
  // Republic of China years: 2026 is 115. Filing covers the year before.
  const filingYear = year - 1911;
  const scope = `適用年度：${filingYear - 1} 年度所得（${filingYear} 年申報）`;

  if (parseDay(taxFiling.start).year !== year) {
    return {
      text: `${scope}\n申報期間：尚未查證，請以財政部公告為準`,
      sources: [],
    };
  }
  return {
    text: `${scope}\n申報期間：${slashed(taxFiling.start)} 至 ${slashed(taxFiling.end)}`,
    sources: [taxFiling.source],
  };
}
