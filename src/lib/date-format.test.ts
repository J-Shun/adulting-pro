import { describe, expect, it } from "vitest";

import {
  distanceText,
  formatFullDate,
  formatShortDate,
  shortDateParts,
} from "./date-format";

const TODAY = "2026-04-28";

describe("formatFullDate", () => {
  it("pads month and day and adds the weekday", () => {
    expect(formatFullDate("2026-05-01")).toBe("2026/05/01（五）");
  });
});

describe("formatShortDate", () => {
  it("leaves out the current year", () => {
    expect(formatShortDate("2026-05-01", TODAY)).toBe("5/1（五）");
  });

  it.each([
    ["2027-05-01", "2027/5/1（六）"],
    ["2025-12-31", "2025/12/31（三）"],
  ])("keeps the year of %s", (date, text) => {
    expect(formatShortDate(date, TODAY)).toBe(text);
  });
});

describe("shortDateParts", () => {
  it("leaves out the current year", () => {
    expect(shortDateParts("2026-12-19", TODAY)).toEqual({
      year: null,
      monthDay: "12/19",
      weekday: "（六）",
    });
  });

  it.each([
    ["2027-02-08", { year: 2027, monthDay: "2/8", weekday: "（一）" }],
    ["2025-12-31", { year: 2025, monthDay: "12/31", weekday: "（三）" }],
    ["2028-02-29", { year: 2028, monthDay: "2/29", weekday: "（二）" }],
  ])("keeps the year of %s", (date, parts) => {
    expect(shortDateParts(date, TODAY)).toEqual(parts);
  });
});

describe("distanceText", () => {
  it.each([
    [{ status: "normal", daysLeft: 48 }, "還有 48 天"],
    [{ status: "due_soon", daysLeft: 0 }, "今天到期"],
    [{ status: "overdue", daysOverdue: 3 }, "逾期 3 天"],
    [{ status: "needs_setup" }, null],
  ] as const)("writes %o as %s", (status, text) => {
    expect(distanceText(status)).toBe(text);
  });
});
