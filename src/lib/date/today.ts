import type { CalendarDay } from "./types";

// Building a DateTimeFormat is slow (it loads locale and timezone data), so
// one instance is created per module and reused. The "en-US" locale only
// fixes the digits to ASCII; the format comes from formatToParts below, not
// from the locale's usual "MM/DD/YYYY" output.
const taipeiFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * The calendar day in Taiwan at the instant `now`. This is the "today" every
 * status and digest rule uses, on the server and in the browser alike,
 * whatever timezone the machine itself is set to.
 *
 * `now` defaults to the current time; tests pass a fixed instant.
 * Throws RangeError for an invalid Date.
 */
export function todayInTaipei(now: Date = new Date()): CalendarDay {
  const parts = Object.fromEntries(
    taipeiFormatter.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
