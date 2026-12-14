// Filtering of the reminder list, as pure functions. It runs in the browser
// on the full list. The choices stay in component state, not in the URL: a
// search can be as private as the reminders themselves, and a URL ends up in
// the browser history and the server logs.
import type { ItemStatus } from "@/lib/date";

import type { ReminderDto } from "./types";

export type StatusFilter = "needs_attention" | "all" | ItemStatus["status"];

/** In the order the menu shows them (UI spec 4.2). */
export const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  needs_attention: "需處理",
  needs_setup: "待設定",
  overdue: "逾期",
  due_soon: "即將到期",
  normal: "正常",
  completed: "已完成",
  disabled: "已停用",
  all: "全部",
};

// The prefix keeps a category the user named "all" apart from "all".
export type CategoryFilter = "all" | "none" | `name:${string}`;

export interface ReminderFilters {
  status: StatusFilter;
  category: CategoryFilter;
  keyword: string;
}

export const DEFAULT_FILTERS: ReminderFilters = {
  status: "needs_attention",
  category: "all",
  keyword: "",
};

/** What "clear filters" sets: everything, not the "needs attention" default. */
export const NO_FILTERS: ReminderFilters = {
  ...DEFAULT_FILTERS,
  status: "all",
};

function matchesStatus(item: ReminderDto, filter: StatusFilter): boolean {
  const { status } = item.status;
  if (filter === "all") return true;
  if (filter === "needs_attention") {
    return status === "overdue" || status === "due_soon";
  }
  return status === filter;
}

function matchesCategory(item: ReminderDto, filter: CategoryFilter): boolean {
  if (filter === "all") return true;
  if (filter === "none") return item.category === null;
  return filter === `name:${item.category}`;
}

// NFKC makes full-width input ("ＡＢＣ", "１") match its half-width form.
const normalize = (text: string) => text.normalize("NFKC").toLowerCase().trim();

function matchesKeyword(item: ReminderDto, keyword: string): boolean {
  const needle = normalize(keyword);
  return [item.title, item.category, item.note].some(
    (text) => text !== null && normalize(text).includes(needle),
  );
}

export function matchesFilters(
  item: ReminderDto,
  { status, category, keyword }: ReminderFilters,
): boolean {
  return (
    matchesStatus(item, status) &&
    matchesCategory(item, category) &&
    matchesKeyword(item, keyword)
  );
}

/** The distinct categories in use, sorted for display. */
export function categoriesOf(items: ReminderDto[]): string[] {
  const names = items.flatMap(({ category }) => category ?? []);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, "zh-Hant"));
}
