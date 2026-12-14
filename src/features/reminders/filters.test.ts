import { describe, expect, it } from "vitest";

import { reminderDto } from "@/test/api/test-reminder-dto";

import {
  categoriesOf,
  DEFAULT_FILTERS,
  matchesFilters,
  SHOW_ALL,
  type ReminderFilters,
} from "./filters";

const items = [
  reminderDto({
    title: "繳房租",
    category: "居家",
    status: { status: "overdue", daysOverdue: 1 },
  }),
  reminderDto({
    title: "iPass 加值",
    category: "交通",
    status: { status: "due_soon", daysLeft: 0 },
  }),
  reminderDto({
    title: "換護照",
    note: "記得帶舊護照與 2 吋照片",
    status: { status: "needs_setup" },
  }),
  reminderDto({
    title: "報稅",
    category: "all",
    status: { status: "normal", daysLeft: 200 },
  }),
  reminderDto({ title: "退租", status: { status: "completed" } }),
  reminderDto({ title: "健身房", status: { status: "disabled" } }),
];

function titles(filters: Partial<ReminderFilters>) {
  return items
    .filter((item) => matchesFilters(item, { ...SHOW_ALL, ...filters }))
    .map(({ title }) => title);
}

describe("matchesFilters", () => {
  it("starts with everything in progress", () => {
    expect(titles(DEFAULT_FILTERS)).toEqual([
      "繳房租",
      "iPass 加值",
      "換護照",
      "報稅",
    ]);
  });

  it.each([
    ["needs_attention", ["繳房租", "iPass 加值"]],
    ["needs_setup", ["換護照"]],
    ["overdue", ["繳房租"]],
    ["due_soon", ["iPass 加值"]],
    ["normal", ["報稅"]],
    ["completed", ["退租"]],
    ["disabled", ["健身房"]],
  ] as const)("filters by status %s", (status, expected) => {
    expect(titles({ status })).toEqual(expected);
  });

  it("can show everything", () => {
    expect(titles({})).toHaveLength(items.length);
  });

  it("filters by category, or by having none", () => {
    expect(titles({ category: "name:居家" })).toEqual(["繳房租"]);
    expect(titles({ category: "none" })).toEqual(["換護照", "退租", "健身房"]);
  });

  it("does not confuse a category named all with no filter", () => {
    expect(titles({ category: "name:all" })).toEqual(["報稅"]);
  });

  it.each([
    ["ipass", ["iPass 加值"]], // case
    ["ＩＰＡＳＳ", ["iPass 加值"]], // full width
    [" 房租 ", ["繳房租"]], // surrounding spaces
    ["照片", ["換護照"]], // in the note
    ["交通", ["iPass 加值"]], // in the category
  ])("searches for %s", (keyword, expected) => {
    expect(titles({ keyword })).toEqual(expected);
  });

  it("requires every filter to match", () => {
    expect(titles({ status: "overdue", keyword: "護照" })).toEqual([]);
  });
});

describe("categoriesOf", () => {
  it("lists each category once and skips items without one", () => {
    const list = [...items, reminderDto({ category: "居家" })];

    expect(new Set(categoriesOf(list))).toEqual(
      new Set(["居家", "交通", "all"]),
    );
    expect(categoriesOf(list)).toHaveLength(3);
  });
});
