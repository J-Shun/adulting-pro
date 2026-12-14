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
  const { year, month, day } = parseDay(date);
  const yearPart = year === parseDay(today).year ? "" : `${year}/`;
  return `${yearPart}${month}/${day}${weekday(date)}`;
}

/**
 * A due date in a list: "5/1（五）・還有 3 天". Only statuses that count
 * days add the second part; a disabled item shows its date alone.
 */
export function formatDueDate(
  date: CalendarDay,
  status: ItemStatus,
  today: CalendarDay,
): string {
  const distance = distanceText(status);
  const text = formatShortDate(date, today);
  return distance === null ? text : `${text}・${distance}`;
}

function distanceText(status: ItemStatus): string | null {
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
