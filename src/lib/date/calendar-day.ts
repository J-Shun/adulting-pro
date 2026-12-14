// Low-level calendar arithmetic on "YYYY-MM-DD" strings.
//
// A day is turned into a "day number" (days since 1970-01-01) with Date.UTC.
// UTC has no daylight saving and no offset, so a UTC day is always exactly
// 86,400,000 ms long and the division below is always an integer. Local-time
// Date methods are never used, so the machine's timezone cannot shift a day.
import type { CalendarDay, DayParts } from "./types";

const MS_PER_DAY = 86_400_000;
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// Date.UTC maps years 0–99 to 1900–1999, so years before 1000 are rejected
// instead of being silently misread. No reminder needs them.
const MIN_YEAR = 1000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Days in `month` (1–12) of `year`, counting February 29 in leap years. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2 && isLeapYear(year)) return 29;
  const days = DAYS_IN_MONTH[month - 1];
  if (days === undefined) throw new RangeError(`Invalid month: ${month}`);
  return days;
}

/** Splits a "YYYY-MM-DD" string. Throws RangeError on any invalid day. */
export function parseDay(value: CalendarDay): DayParts {
  const match = DAY_PATTERN.exec(value);
  if (!match) throw new RangeError(`Not a YYYY-MM-DD day: "${value}"`);

  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  if (y < MIN_YEAR || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) {
    throw new RangeError(`Not a real calendar day: "${value}"`);
  }
  return { year: y, month: m, day: d };
}

export function formatDay({ year, month, day }: DayParts): CalendarDay {
  const pad = (n: number, width: number) => String(n).padStart(width, "0");
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

function toDayNumber(value: CalendarDay): number {
  const { year, month, day } = parseDay(value);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

function fromDayNumber(dayNumber: number): CalendarDay {
  const date = new Date(dayNumber * MS_PER_DAY);
  return formatDay({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

/** Day of the week: 0 is Sunday, 6 is Saturday, as in Date#getUTCDay. */
export function dayOfWeek(date: CalendarDay): number {
  return new Date(toDayNumber(date) * MS_PER_DAY).getUTCDay();
}

/** `date` moved by `days` calendar days (negative moves back). */
export function addDays(date: CalendarDay, days: number): CalendarDay {
  return fromDayNumber(toDayNumber(date) + days);
}

/** Calendar days from `from` to `to`: positive when `to` is later. */
export function diffDays(to: CalendarDay, from: CalendarDay): number {
  return toDayNumber(to) - toDayNumber(from);
}
