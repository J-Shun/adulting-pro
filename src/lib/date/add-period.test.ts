import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { anchorFromDate, addPeriod } from "./add-period";
import { daysInMonth, diffDays, formatDay, parseDay } from "./calendar-day";
import { anyAnchorDay, anyDay } from "./test-arbitraries";
import type { IntervalUnit } from "./types";

/** Applies addPeriod `times` times, keeping the same anchor throughout. */
function chain(
  start: string,
  times: number,
  value: number,
  unit: IntervalUnit,
  anchorDay?: number,
): string[] {
  const dates: string[] = [];
  let current = start;
  for (let i = 0; i < times; i++) {
    current = addPeriod(current, value, unit, anchorDay);
    dates.push(current);
  }
  return dates;
}

/** Months since year 0, to compare how far two days are apart in months. */
function monthIndex(date: string): number {
  const { year, month } = parseDay(date);
  return year * 12 + month - 1;
}

describe("US-06 month ends and leap years", () => {
  it("US-06-AC1 anchor Jan 31, every month: Feb 28 → Mar 31 → Apr 30", () => {
    expect(chain("2026-01-31", 3, 1, "month", 31)).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it("US-06-AC2 in a leap year, Jan 31 is followed by Feb 29", () => {
    expect(addPeriod("2028-01-31", 1, "month", 31)).toBe("2028-02-29");
  });

  it("US-06-AC3 anchor Feb 29, every year: Feb 28 in common years, Feb 29 again in the next leap year", () => {
    expect(chain("2028-02-29", 4, 1, "year", 29)).toEqual([
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });

  it("US-06-AC4 after the due date is edited to the 15th, later dates follow the 15th", () => {
    // The schedule was anchored on the 31st; the user edits the date to Apr 15.
    const edited = "2026-04-15";
    const anchor = anchorFromDate(edited);
    expect(anchor).toBe(15);
    expect(chain(edited, 3, 1, "month", anchor)).toEqual([
      "2026-05-15",
      "2026-06-15",
      "2026-07-15",
    ]);
  });
});

describe("addPeriod", () => {
  describe("day and week units add calendar days", () => {
    it.each([
      ["2026-12-31", 1, "day", "2027-01-01"],
      ["2028-02-28", 1, "day", "2028-02-29"],
      ["2026-02-28", 1, "day", "2026-03-01"],
      ["2026-01-01", 365, "day", "2027-01-01"],
      ["2026-12-25", 1, "week", "2027-01-01"],
      ["2028-02-22", 1, "week", "2028-02-29"],
      ["2026-01-01", 52, "week", "2026-12-31"],
    ] as const)("%s + %i %s → %s", (date, value, unit, expected) => {
      expect(addPeriod(date, value, unit)).toBe(expected);
    });

    it("ignores the anchor", () => {
      expect(addPeriod("2026-02-28", 1, "day", 31)).toBe("2026-03-01");
      expect(addPeriod("2026-02-28", 1, "week", 31)).toBe("2026-03-07");
    });
  });

  describe("month and year units", () => {
    it.each([
      ["2026-03-15", 3, "month", "2026-06-15"], // every 3 months (air filter)
      ["2026-11-30", 3, "month", "2027-02-28"], // across a year end, clamped
      ["2026-12-01", 1, "month", "2027-01-01"],
      ["2026-05-01", 24, "month", "2028-05-01"],
      ["2026-05-01", 1, "year", "2027-05-01"], // tax reminder
      ["2026-08-20", 10, "year", "2036-08-20"], // passport
      ["2099-02-28", 1, "year", "2100-02-28"], // 2100 is not a leap year
    ] as const)("%s + %i %s → %s", (date, value, unit, expected) => {
      expect(addPeriod(date, value, unit)).toBe(expected);
    });

    it("uses the day of the date when there is no anchor", () => {
      expect(addPeriod("2026-01-31", 1, "month")).toBe("2026-02-28");
      expect(addPeriod("2026-01-31", 1, "month", null)).toBe("2026-02-28");
    });

    it("drifts without the anchor: why the anchor is stored", () => {
      // Feeding each result back without an anchor loses the 31st for good.
      expect(chain("2026-01-31", 3, 1, "month")).toEqual([
        "2026-02-28",
        "2026-03-28",
        "2026-04-28",
      ]);
    });

    it("2000 is a leap year (divisible by 400)", () => {
      expect(addPeriod("1999-02-28", 1, "year", 29)).toBe("2000-02-29");
    });
  });

  describe("rejects invalid input", () => {
    it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
      "interval value %d",
      (value) => {
        expect(() => addPeriod("2026-01-01", value, "month")).toThrow(
          RangeError,
        );
      },
    );

    it.each([0, 32, 15.5])("anchor day %d", (anchorDay) => {
      expect(() => addPeriod("2026-01-01", 1, "month", anchorDay)).toThrow(
        RangeError,
      );
    });

    it("an invalid date", () => {
      expect(() => addPeriod("2026-02-30", 1, "month")).toThrow(RangeError);
    });
  });

  describe("invariants", () => {
    const monthOrYear = fc.constantFrom<IntervalUnit>("month", "year");
    const dayOrWeek = fc.constantFrom<IntervalUnit>("day", "week");
    const anyValue = fc.integer({ min: 1, max: 24 });

    it("always moves forward", () => {
      fc.assert(
        fc.property(
          anyDay,
          anyValue,
          fc.constantFrom<IntervalUnit>("day", "week", "month", "year"),
          fc.option(anyAnchorDay, { nil: undefined }),
          (date, value, unit, anchor) => {
            expect(
              diffDays(addPeriod(date, value, unit, anchor), date),
            ).toBeGreaterThan(0);
          },
        ),
      );
    });

    it("day and week units add exactly value × 1 or value × 7 days", () => {
      fc.assert(
        fc.property(anyDay, anyValue, dayOrWeek, (date, value, unit) => {
          const step = unit === "week" ? 7 : 1;
          expect(diffDays(addPeriod(date, value, unit), date)).toBe(
            value * step,
          );
        }),
      );
    });

    it("month and year units move exactly that many months, never skipping one", () => {
      fc.assert(
        fc.property(
          anyDay,
          anyValue,
          monthOrYear,
          anyAnchorDay,
          (date, value, unit, anchor) => {
            const months = unit === "year" ? value * 12 : value;
            const result = addPeriod(date, value, unit, anchor);
            expect(monthIndex(result) - monthIndex(date)).toBe(months);
          },
        ),
      );
    });

    it("month and year units land on min(anchor, days in that month)", () => {
      fc.assert(
        fc.property(
          anyDay,
          anyValue,
          monthOrYear,
          anyAnchorDay,
          (date, value, unit, anchor) => {
            const { year, month, day } = parseDay(
              addPeriod(date, value, unit, anchor),
            );
            expect(day).toBe(Math.min(anchor, daysInMonth(year, month)));
          },
        ),
      );
    });

    it("anchor 31 every N months always lands on the month's last day", () => {
      fc.assert(
        fc.property(anyDay, anyValue, (date, value) => {
          const { year, month, day } = parseDay(
            addPeriod(date, value, "month", 31),
          );
          expect(day).toBe(daysInMonth(year, month));
        }),
      );
    });

    it("with a fixed anchor, k steps of N equal one step of k × N (no drift)", () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1900, max: 2200 }),
          fc.integer({ min: 1, max: 12 }),
          anyAnchorDay,
          fc.integer({ min: 1, max: 12 }),
          fc.integer({ min: 1, max: 10 }),
          monthOrYear,
          (year, month, anchor, value, k, unit) => {
            // A start date that is consistent with its anchor.
            const start = formatDay({
              year,
              month,
              day: Math.min(anchor, daysInMonth(year, month)),
            });
            const stepped = chain(start, k, value, unit, anchor).at(-1);
            expect(stepped).toBe(addPeriod(start, value * k, unit, anchor));
          },
        ),
      );
    });
  });
});
