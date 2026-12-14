import { describe, expect, it } from "vitest";

import { leadDaysLabel, scheduleSummary } from "./labels";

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
