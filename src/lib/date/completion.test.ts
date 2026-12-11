import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { addPeriod } from "./add-period";
import { diffDays } from "./calendar-day";
import {
  canComplete,
  nextDueAfterCompletion,
  NotCompletableError,
} from "./completion";
import { anyDay } from "./test-arbitraries";
import { oneTimeItem, recurringItem } from "./test-items";
import type { DateEngineItem, IntervalUnit } from "./types";

describe("US-07 completing an item", () => {
  it("US-07-AC3 fixed_due_date rent due Mar 1, completed Apr 10, is next due Apr 1 (no skipped period)", () => {
    const rent = recurringItem({
      recurrenceMode: "fixed_due_date",
      intervalValue: 1,
      intervalUnit: "month",
      nextDueDate: "2026-03-01",
      anchorDay: 1,
    });
    expect(nextDueAfterCompletion(rent, "2026-04-10")).toEqual({
      lifecycle: "active",
      nextDueDate: "2026-04-01",
      anchorDay: 1,
    });
  });

  it("US-07-AC4 completion_based air filter every 3 months, completed Apr 10, is next due Jul 10", () => {
    const filter = recurringItem({
      recurrenceMode: "completion_based",
      intervalValue: 3,
      intervalUnit: "month",
      nextDueDate: "2026-04-01",
      anchorDay: 1,
    });
    expect(nextDueAfterCompletion(filter, "2026-04-10")).toEqual({
      lifecycle: "active",
      nextDueDate: "2026-07-10",
      anchorDay: 10,
    });
  });
});

describe("nextDueAfterCompletion", () => {
  it("closes a one-time item without scheduling a next date", () => {
    const item = oneTimeItem({ nextDueDate: "2026-12-01" });
    expect(nextDueAfterCompletion(item, "2026-12-05")).toEqual({
      lifecycle: "completed",
      nextDueDate: "2026-12-01",
      anchorDay: null,
    });
  });

  describe("fixed_due_date", () => {
    it("keeps anchor 31 across a short month", () => {
      const item = recurringItem({ nextDueDate: "2026-02-28", anchorDay: 31 });
      expect(nextDueAfterCompletion(item, "2026-02-28")).toEqual({
        lifecycle: "active",
        nextDueDate: "2026-03-31",
        anchorDay: 31,
      });
    });

    it("advances from the due date even when completed early", () => {
      const item = recurringItem({ nextDueDate: "2026-12-31", anchorDay: 31 });
      expect(nextDueAfterCompletion(item, "2026-12-20").nextDueDate).toBe(
        "2027-01-31",
      );
    });

    it("falls back to the due date's day when no anchor is stored", () => {
      const item = recurringItem({
        nextDueDate: "2026-05-20",
        anchorDay: null,
      });
      expect(nextDueAfterCompletion(item, "2026-05-20")).toEqual({
        lifecycle: "active",
        nextDueDate: "2026-06-20",
        anchorDay: 20,
      });
    });

    it("ignores the anchor for day and week units", () => {
      const item = recurringItem({
        intervalValue: 2,
        intervalUnit: "week",
        nextDueDate: "2026-12-25",
        anchorDay: 25,
      });
      expect(nextDueAfterCompletion(item, "2026-12-25").nextDueDate).toBe(
        "2027-01-08",
      );
    });
  });

  describe("completion_based", () => {
    const filter = (overrides: Partial<DateEngineItem> = {}) =>
      recurringItem({ recurrenceMode: "completion_based", ...overrides });

    it("advances from an early completion and resets the anchor", () => {
      const item = filter({ nextDueDate: "2026-03-31", anchorDay: 31 });
      expect(nextDueAfterCompletion(item, "2026-03-15")).toEqual({
        lifecycle: "active",
        nextDueDate: "2026-04-15",
        anchorDay: 15,
      });
    });

    it("clamps the new period to the month end from the completion day", () => {
      const item = filter({ nextDueDate: "2026-01-25", anchorDay: 25 });
      expect(nextDueAfterCompletion(item, "2026-01-31")).toEqual({
        lifecycle: "active",
        nextDueDate: "2026-02-28",
        anchorDay: 31,
      });
    });

    it("can be completed with an interval but no date: the completion date becomes the base", () => {
      const passport = filter({
        intervalValue: 10,
        intervalUnit: "year",
        nextDueDate: null,
        anchorDay: null,
      });
      expect(nextDueAfterCompletion(passport, "2026-08-20")).toEqual({
        lifecycle: "active",
        nextDueDate: "2036-08-20",
        anchorDay: 20,
      });
    });
  });

  it("rejects an invalid completion date", () => {
    expect(() => nextDueAfterCompletion(recurringItem(), "2026-13-01")).toThrow(
      RangeError,
    );
  });
});

describe("canComplete", () => {
  it.each([
    ["an active one-time item with a date", oneTimeItem()],
    ["a set-up fixed_due_date item", recurringItem()],
    [
      "a completion_based item with no date",
      recurringItem({ recurrenceMode: "completion_based", nextDueDate: null }),
    ],
  ])("allows %s", (_, item) => {
    expect(canComplete(item)).toBe(true);
  });

  it.each([
    ["a one-time item with no date", oneTimeItem({ nextDueDate: null })],
    [
      "a fixed_due_date item with no date",
      recurringItem({ nextDueDate: null }),
    ],
    [
      "a recurring item with no interval value",
      recurringItem({ intervalValue: null }),
    ],
    [
      "a recurring item with no interval unit",
      recurringItem({ intervalUnit: null }),
    ],
    [
      "a completion_based item with no interval",
      recurringItem({
        recurrenceMode: "completion_based",
        intervalValue: null,
        intervalUnit: null,
        nextDueDate: null,
      }),
    ],
    [
      "a recurring item with no recurrence mode",
      recurringItem({ recurrenceMode: null }),
    ],
    ["a disabled item", recurringItem({ lifecycle: "disabled" })],
    [
      "an already completed one-time item",
      oneTimeItem({ lifecycle: "completed" }),
    ],
  ])("refuses %s, and completing it throws", (_, item) => {
    expect(canComplete(item)).toBe(false);
    expect(() => nextDueAfterCompletion(item, "2026-12-11")).toThrow(
      NotCompletableError,
    );
  });
});

describe("invariants", () => {
  const anyUnit = fc.constantFrom<IntervalUnit>("day", "week", "month", "year");
  const anyValue = fc.integer({ min: 1, max: 24 });

  it("fixed_due_date: the next date depends only on the due date, never on when it was completed", () => {
    fc.assert(
      fc.property(
        anyDay,
        anyDay,
        anyDay,
        anyValue,
        anyUnit,
        (due, completedA, completedB, value, unit) => {
          const item = recurringItem({
            nextDueDate: due,
            intervalValue: value,
            intervalUnit: unit,
            anchorDay: null,
          });
          const a = nextDueAfterCompletion(item, completedA);
          expect(a).toEqual(nextDueAfterCompletion(item, completedB));
          expect(a.nextDueDate).toBe(addPeriod(due, value, unit));
        },
      ),
    );
  });

  it("completion_based: the next date is one period after the completion date", () => {
    fc.assert(
      fc.property(
        fc.option(anyDay, { nil: null }),
        anyDay,
        anyValue,
        anyUnit,
        (due, completedOn, value, unit) => {
          const item = recurringItem({
            recurrenceMode: "completion_based",
            nextDueDate: due,
            intervalValue: value,
            intervalUnit: unit,
          });
          const { nextDueDate } = nextDueAfterCompletion(item, completedOn);
          expect(nextDueDate).toBe(addPeriod(completedOn, value, unit));
          expect(diffDays(nextDueDate!, completedOn)).toBeGreaterThan(0);
        },
      ),
    );
  });
});
