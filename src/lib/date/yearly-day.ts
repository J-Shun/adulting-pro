import { daysInMonth, formatDay, parseDay } from "./calendar-day";
import type { CalendarDay, DayParts } from "./types";

/**
 * The first `month`/`day` on or after `today`: today itself when it is that
 * day, otherwise later this year or next year. For events on the same date
 * every year, such as tax filing opening on May 1.
 *
 * Throws RangeError for a day that does not exist every year, so February 29
 * is rejected rather than moved.
 */
export function nextYearlyDay(
  today: CalendarDay,
  { month, day }: Pick<DayParts, "month" | "day">,
): CalendarDay {
  const { year } = parseDay(today);
  // 2001 is a common year: what exists there exists in every year.
  if (!Number.isInteger(day) || day < 1 || day > daysInMonth(2001, month)) {
    throw new RangeError(`Not a day of every year: ${month}/${day}`);
  }
  const thisYear = formatDay({ year, month, day });
  // "YYYY-MM-DD" strings sort in calendar order.
  return thisYear >= today
    ? thisYear
    : formatDay({ year: year + 1, month, day });
}
