import { addDays, daysInMonth, formatDay, parseDay } from "./calendar-day";
import type { CalendarDay, IntervalUnit } from "./types";

/**
 * The anchor day a schedule keeps when its date is set to `date`: the day of
 * the month. Used when an item is created, when the user edits its date or
 * interval, and when a completion_based item is completed.
 */
export function anchorFromDate(date: CalendarDay): number {
  return parseDay(date).day;
}

/**
 * `date` moved forward by `value` units.
 *
 * Day and week units add plain calendar days and ignore the anchor.
 *
 * Month and year units move the month first, then pick the day as
 * `min(anchorDay, days in that month)`. The anchor is the day the schedule
 * started on and never changes, so a short month does not drag later dates
 * down: with anchor 31, Jan 31 → Feb 28 → Mar 31. Without an anchor the day
 * of `date` is used.
 *
 * Throws RangeError unless `value` is a positive integer and `anchorDay` is
 * an integer from 1 to 31. The per-unit upper limits (365 days, 52 weeks…)
 * are input validation and live in the Zod schemas, not here.
 */
export function addPeriod(
  date: CalendarDay,
  value: number,
  unit: IntervalUnit,
  anchorDay?: number | null,
): CalendarDay {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`Interval must be a positive integer: ${value}`);
  }
  if (
    anchorDay != null &&
    (!Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31)
  ) {
    throw new RangeError(`Anchor day must be 1–31: ${anchorDay}`);
  }

  switch (unit) {
    case "day":
      return addDays(date, value);
    case "week":
      return addDays(date, value * 7);
    case "month":
      return addMonths(date, value, anchorDay);
    case "year":
      return addMonths(date, value * 12, anchorDay);
  }
}

function addMonths(
  date: CalendarDay,
  months: number,
  anchorDay: number | null | undefined,
): CalendarDay {
  const { year, month, day } = parseDay(date);
  // Count months from year 0 so one division handles any year rollover.
  const monthIndex = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(monthIndex / 12);
  const targetMonth = (monthIndex % 12) + 1;
  return formatDay({
    year: targetYear,
    month: targetMonth,
    day: Math.min(anchorDay ?? day, daysInMonth(targetYear, targetMonth)),
  });
}
