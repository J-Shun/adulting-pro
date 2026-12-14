import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { diffDays, parseDay } from "./calendar-day";
import { anyDay } from "./test-arbitraries";
import { todayInTaipei } from "./today";
import { nextYearlyDay } from "./yearly-day";

const MAY_1 = { month: 5, day: 1 };

describe("nextYearlyDay", () => {
  it.each([
    ["2026-04-30", "2026-05-01"], // the day before
    ["2026-05-01", "2026-05-01"], // the day itself
    ["2026-05-02", "2027-05-01"], // the day after
    ["2026-12-31", "2027-05-01"],
    ["2027-01-01", "2027-05-01"],
  ])("on %s the next May 1 is %s", (today, expected) => {
    expect(nextYearlyDay(today, MAY_1)).toBe(expected);
  });

  // Midnight in Taipei is 16:00 UTC the day before.
  it.each([
    ["2026-04-30T15:59:59Z", "2026-05-01"], // Apr 30 in Taipei
    ["2026-04-30T16:00:00Z", "2026-05-01"], // May 1 in Taipei, Apr 30 in UTC
    ["2026-05-01T15:59:59Z", "2026-05-01"], // last second of May 1 in Taipei
    ["2026-05-01T16:00:00Z", "2027-05-01"], // May 2 in Taipei, May 1 in UTC
  ])("at %s, going by the day in Taipei, it is %s", (instant, expected) => {
    expect(nextYearlyDay(todayInTaipei(new Date(instant)), MAY_1)).toBe(
      expected,
    );
  });

  it.each([
    { month: 2, day: 29 },
    { month: 4, day: 31 },
    { month: 13, day: 1 },
    { month: 5, day: 0 },
    { month: 5, day: 1.5 },
  ])("rejects $month/$day, which is not in every year", (yearlyDay) => {
    expect(() => nextYearlyDay("2028-01-01", yearlyDay)).toThrow(RangeError);
  });

  it("is always that month and day, from 0 to 365 days ahead", () => {
    fc.assert(
      fc.property(
        anyDay,
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        (today, month, day) => {
          const next = nextYearlyDay(today, { month, day });
          expect(parseDay(next)).toMatchObject({ month, day });
          const ahead = diffDays(next, today);
          expect(ahead).toBeGreaterThanOrEqual(0);
          expect(ahead).toBeLessThanOrEqual(365);
        },
      ),
    );
  });
});
