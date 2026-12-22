// How calendar days are written in the UI (UI spec 1.2). The calculations
// live in @/lib/date; this file only turns results into text.
import {
  dayOfWeek,
  parseDay,
  type CalendarDay,
  type ItemStatus,
} from "@/lib/date";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"] as const;

function weekday(date: CalendarDay): string {
  return `（${WEEKDAYS[dayOfWeek(date)]}）`;
}

/** "2026/05/01（五）", for details and history. */
export function formatFullDate(date: CalendarDay): string {
  return `${date.replaceAll("-", "/")}${weekday(date)}`;
}

/** "5/1（五）", or "2027/5/1（六）" when the year is not today's. */
export function formatShortDate(date: CalendarDay, today: CalendarDay): string {
  const { year, monthDay, weekday } = shortDateParts(date, today);
  return `${year === null ? "" : `${year}/`}${monthDay}${weekday}`;
}

/**
 * The pieces of a short date, for a layout that stacks them (the date
 * sticker of a reminder card): { year: null, monthDay: "5/1", weekday:
 * "（五）" }, with the year only when it is not today's.
 */
export function shortDateParts(
  date: CalendarDay,
  today: CalendarDay,
): { year: number | null; monthDay: string; weekday: string } {
  const { year, month, day } = parseDay(date);
  return {
    year: year === parseDay(today).year ? null : year,
    monthDay: `${month}/${day}`,
    weekday: weekday(date),
  };
}

/**
 * How far away a due date is: "還有 3 天", "今天到期" or "逾期 2 天";
 * null for statuses that do not count days.
 */
export function distanceText(status: ItemStatus): string | null {
  switch (status.status) {
    case "overdue":
      return `逾期 ${status.daysOverdue} 天`;
    case "due_soon":
    case "normal":
      return status.daysLeft === 0 ? "今天到期" : `還有 ${status.daysLeft} 天`;
    default:
      return null;
  }
}
