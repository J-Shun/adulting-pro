// Date engine: pure functions on "YYYY-MM-DD" calendar days, shared by the
// client and the server. "Today" is always the calendar day in Asia/Taipei.
// Import from "@/lib/date", not from the individual files.
export { addPeriod, anchorFromDate } from "./add-period";
export {
  addDays,
  dayOfWeek,
  daysInMonth,
  diffDays,
  formatDay,
  isLeapYear,
  parseDay,
} from "./calendar-day";
export {
  canComplete,
  nextDueAfterCompletion,
  NotCompletableError,
  type CompletionResult,
} from "./completion";
export { evaluateNode } from "./nodes";
export { computeStatus, effectiveLeadDays } from "./status";
export { todayInTaipei } from "./today";
export { nextYearlyDay } from "./yearly-day";
export type {
  CalendarDay,
  DateEngineItem,
  DayParts,
  DigestNode,
  IntervalUnit,
  ItemStatus,
} from "./types";
