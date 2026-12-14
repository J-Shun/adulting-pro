import { describe, expect, it } from "vitest";

import { formatDueDate, formatFullDate, formatShortDate } from "./date-format";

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

describe("formatDueDate", () => {
  it.each([
    [{ status: "due_soon", daysLeft: 3 }, "5/1（五）・還有 3 天"],
    [{ status: "normal", daysLeft: 143 }, "5/1（五）・還有 143 天"],
    [{ status: "due_soon", daysLeft: 0 }, "5/1（五）・今天到期"],
    [{ status: "overdue", daysOverdue: 2 }, "5/1（五）・逾期 2 天"],
    [{ status: "disabled" }, "5/1（五）"],
    [{ status: "completed" }, "5/1（五）"],
    [{ status: "needs_setup" }, "5/1（五）"],
  ] as const)("writes %o as %s", (status, text) => {
    expect(formatDueDate("2026-05-01", status, TODAY)).toBe(text);
  });
});
