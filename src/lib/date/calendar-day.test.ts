import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  addDays,
  dayOfWeek,
  daysInMonth,
  diffDays,
  formatDay,
  isLeapYear,
  parseDay,
} from "./calendar-day";
import { anyDay } from "./test-arbitraries";

describe("isLeapYear", () => {
  it.each([
    [2024, true],
    [2026, false],
    [2028, true],
    [1900, false], // divisible by 100, not by 400
    [2000, true], // divisible by 400
    [2100, false],
  ])("%i → %s", (year, expected) => {
    expect(isLeapYear(year)).toBe(expected);
  });
});

describe("daysInMonth", () => {
  it("knows every month of a common year", () => {
    const days = Array.from({ length: 12 }, (_, i) => daysInMonth(2026, i + 1));
    expect(days).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
  });

  it("gives February 29 days in a leap year", () => {
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
  });

  it.each([0, 13])("rejects month %i", (month) => {
    expect(() => daysInMonth(2026, month)).toThrow(RangeError);
  });
});

describe("parseDay", () => {
  it("splits a day into numbers with a 1-based month", () => {
    expect(parseDay("2026-12-11")).toEqual({ year: 2026, month: 12, day: 11 });
  });

  it.each(["2028-02-29", "2000-02-29", "2026-01-31", "1000-01-01"])(
    "accepts the real day %s",
    (value) => {
      expect(() => parseDay(value)).not.toThrow();
    },
  );

  it.each([
    "",
    "2026-2-1",
    "2026/02/01",
    "2026-02-01T00:00:00Z",
    " 2026-02-01",
    "20260201",
  ])("rejects the malformed string %j", (value) => {
    expect(() => parseDay(value)).toThrow(RangeError);
  });

  it.each([
    "2026-02-29", // not a leap year
    "2100-02-29", // century, not a leap year
    "2026-04-31",
    "2026-13-01",
    "2026-00-10",
    "2026-01-00",
    "0999-12-31", // before MIN_YEAR
  ])("rejects the impossible day %s", (value) => {
    expect(() => parseDay(value)).toThrow(RangeError);
  });
});

describe("formatDay", () => {
  it("zero-pads month and day", () => {
    expect(formatDay({ year: 2026, month: 3, day: 5 })).toBe("2026-03-05");
  });

  it("round-trips with parseDay for any real day", () => {
    fc.assert(
      fc.property(anyDay, (day) => {
        expect(formatDay(parseDay(day))).toBe(day);
      }),
    );
  });
});

describe("addDays", () => {
  it.each([
    ["2026-01-31", 1, "2026-02-01"], // month end
    ["2026-02-28", 1, "2026-03-01"], // common-year February
    ["2028-02-28", 1, "2028-02-29"], // leap-year February
    ["2026-12-31", 1, "2027-01-01"], // year end
    ["2026-03-01", -1, "2026-02-28"],
    ["2026-12-11", 0, "2026-12-11"],
    ["2026-01-01", 365, "2027-01-01"],
    ["2028-01-01", 366, "2029-01-01"],
  ])("%s %+i → %s", (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });

  it("rejects an invalid starting day", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow(RangeError);
  });
});

describe("diffDays", () => {
  it.each([
    ["2026-12-12", "2026-12-11", 1],
    ["2026-12-11", "2026-12-12", -1],
    ["2026-12-11", "2026-12-11", 0],
    ["2027-01-01", "2026-12-31", 1], // across a year boundary
    ["2029-01-01", "2028-01-01", 366], // a whole leap year
  ])("%s − %s = %i", (to, from, expected) => {
    expect(diffDays(to, from)).toBe(expected);
  });

  it("undoes addDays for any day and offset", () => {
    fc.assert(
      fc.property(
        anyDay,
        fc.integer({ min: -36_500, max: 36_500 }),
        (day, n) => {
          expect(diffDays(addDays(day, n), day)).toBe(n);
        },
      ),
    );
  });
});

describe("dayOfWeek", () => {
  it.each([
    ["2026-05-01", 5], // Friday
    ["2026-05-03", 0], // Sunday
    ["1970-01-01", 4], // day number 0
    ["1969-12-31", 3], // negative day number
    ["2028-02-29", 2],
  ])("%s → %i", (day, expected) => {
    expect(dayOfWeek(day)).toBe(expected);
  });

  it("moves one weekday per day and repeats every 7", () => {
    fc.assert(
      fc.property(anyDay, (day) => {
        expect(dayOfWeek(addDays(day, 1))).toBe((dayOfWeek(day) + 1) % 7);
        expect(dayOfWeek(addDays(day, 7))).toBe(dayOfWeek(day));
      }),
    );
  });
});
