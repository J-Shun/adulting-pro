// The Chinese wording of reminder values, shared by the list and the form.
import type { CalendarDay } from "@/lib/date";
import { formatShortDate } from "@/lib/date-format";

import type { ReminderDto } from "./types";
import { INTERVAL_UNIT_LABELS, type LEAD_DAYS_OPTIONS } from "./schemas";

type LeadDays = (typeof LEAD_DAYS_OPTIONS)[number];

export const LEAD_DAYS_LABELS: Record<LeadDays, string> = {
  0: "當天",
  7: "1 週",
  14: "2 週",
  30: "1 個月",
  60: "2 個月",
  90: "3 個月",
  180: "6 個月",
  365: "1 年",
};

/** Any number of lead days; one without a name is counted in days. */
export function leadDaysLabel(days: number): string {
  return (LEAD_DAYS_LABELS as Record<number, string>)[days] ?? `${days} 天`;
}

/**
 * "下一次 5/1（五）" for a reminder that was just completed, saying so when
 * that day has passed too. Nothing for one that is done for good.
 */
export function nextDueSummary(
  item: Pick<ReminderDto, "lifecycle" | "nextDueDate" | "status">,
  today: CalendarDay,
): string | undefined {
  if (item.lifecycle !== "active" || item.nextDueDate === null) return;
  const next = `下一次 ${formatShortDate(item.nextDueDate, today)}`;
  return item.status.status === "overdue" ? `${next}・下一期仍逾期` : next;
}

/** "每 3 個月・依完成日", or what stands in for it without an interval. */
export function scheduleSummary(
  item: Pick<
    ReminderDto,
    "kind" | "recurrenceMode" | "intervalValue" | "intervalUnit"
  >,
): string {
  if (item.kind === "one_time") return "單次";
  if (item.intervalValue === null || item.intervalUnit === null) {
    return "週期未設定";
  }
  const basis =
    item.recurrenceMode === "completion_based" ? "依完成日" : "依到期日";
  return `每 ${item.intervalValue} ${INTERVAL_UNIT_LABELS[item.intervalUnit]}・${basis}`;
}
