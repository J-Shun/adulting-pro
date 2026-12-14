import { describe, expect, it } from "vitest";

import { reminderDto } from "@/test/api/test-reminder-dto";

import { leadDaysLabel, nextDueSummary, scheduleSummary } from "./labels";

describe("scheduleSummary", () => {
  it.each([
    ["completion_based", 3, "month", "每 3 個月・依完成日"],
    ["fixed_due_date", 1, "year", "每 1 年・依到期日"],
    ["fixed_due_date", null, null, "週期未設定"],
  ] as const)("describes %s, every %s %s", (mode, value, unit, text) => {
    expect(
      scheduleSummary({
        kind: "recurring",
        recurrenceMode: mode,
        intervalValue: value,
        intervalUnit: unit,
      }),
    ).toBe(text);
  });

  it("calls a one-time item 單次", () => {
    expect(
      scheduleSummary({
        kind: "one_time",
        recurrenceMode: null,
        intervalValue: null,
        intervalUnit: null,
      }),
    ).toBe("單次");
  });
});

describe("leadDaysLabel", () => {
  it("names the offered choices and counts anything else in days", () => {
    expect(leadDaysLabel(0)).toBe("當天");
    expect(leadDaysLabel(7)).toBe("1 週");
    expect(leadDaysLabel(5)).toBe("5 天");
  });
});

describe("nextDueSummary", () => {
  const today = "2026-04-10";

  it("gives the next date, and says when it has passed", () => {
    const item = reminderDto({ nextDueDate: "2027-01-05" });
    expect(nextDueSummary(item, today)).toBe("下一次 2027/1/5（二）");

    expect(
      nextDueSummary(
        {
          ...item,
          nextDueDate: "2026-04-01",
          status: { status: "overdue", daysOverdue: 9 },
        },
        today,
      ),
    ).toBe("下一次 4/1（三）・下一期仍逾期");
  });

  it("is empty for a one-time reminder that is done", () => {
    expect(
      nextDueSummary(reminderDto({ lifecycle: "completed" }), today),
    ).toBeUndefined();
  });
});
