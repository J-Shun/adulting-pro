import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { addDays } from "./calendar-day";
import { computeStatus } from "./status";
import { anyDay } from "./test-arbitraries";
import { oneTimeItem, recurringItem } from "./test-items";
import { todayInTaipei } from "./today";
import type { DateEngineItem, ItemStatus } from "./types";

const TODAY = "2026-12-11";

describe("US-05 reading the status", () => {
  const leadSeven = (nextDueDate: string) =>
    recurringItem({ leadDays: 7, nextDueDate });

  it("US-05-AC1 lead 7 days, due today + 7 (d = N): due soon", () => {
    expect(computeStatus(leadSeven("2026-12-18"), TODAY)).toEqual({
      status: "due_soon",
      daysLeft: 7,
    });
  });

  it("US-05-AC2 the same item due today + 8 (d = N + 1): normal", () => {
    expect(computeStatus(leadSeven("2026-12-19"), TODAY)).toEqual({
      status: "normal",
      daysLeft: 8,
    });
  });

  it("US-05-AC3 due today (d = 0): due soon with 0 days left, shown as 'due today'", () => {
    expect(computeStatus(leadSeven(TODAY), TODAY)).toEqual({
      status: "due_soon",
      daysLeft: 0,
    });
  });

  it("US-05-AC4 due yesterday (d = −1): overdue by 1 day", () => {
    expect(computeStatus(leadSeven("2026-12-10"), TODAY)).toEqual({
      status: "overdue",
      daysOverdue: 1,
    });
  });

  it("US-05-AC5 disabled with a past date: disabled, not overdue", () => {
    const item = recurringItem({
      lifecycle: "disabled",
      nextDueDate: "2026-01-01",
    });
    expect(computeStatus(item, TODAY)).toEqual({
      status: "disabled",
    });
  });
});

describe("computeStatus", () => {
  const status = (item: DateEngineItem, today = TODAY) =>
    computeStatus(item, today).status;

  describe("priority order", () => {
    it("disabled beats needs setup", () => {
      expect(
        status(recurringItem({ lifecycle: "disabled", nextDueDate: null })),
      ).toBe("disabled");
    });

    it("a completed one-time item stays completed, even past its date", () => {
      const item = oneTimeItem({
        lifecycle: "completed",
        nextDueDate: "2026-01-01",
      });
      expect(status(item)).toBe("completed");
    });

    it("needs setup beats any date rule", () => {
      expect(status(recurringItem({ intervalValue: null }))).toBe(
        "needs_setup",
      );
    });
  });

  describe("needs setup", () => {
    it.each([
      ["a one-time item with no date", oneTimeItem({ nextDueDate: null })],
      ["a recurring item with no date", recurringItem({ nextDueDate: null })],
      [
        "a recurring item with no interval value",
        recurringItem({ intervalValue: null }),
      ],
      [
        "a recurring item with no interval unit",
        recurringItem({ intervalUnit: null }),
      ],
    ])("%s", (_, item) => {
      expect(status(item)).toBe("needs_setup");
    });

    it("a one-time item never needs an interval", () => {
      expect(status(oneTimeItem({ nextDueDate: "2027-06-01" }))).toBe("normal");
    });
  });

  describe("lead days N", () => {
    it("is the item's own lead days", () => {
      const item = (leadDays: number) =>
        recurringItem({ leadDays, nextDueDate: "2026-12-25" }); // d = 14
      expect(status(item(14))).toBe("due_soon");
      expect(status(item(13))).toBe("normal");
    });

    it("with N = 0 only the due day itself is due soon", () => {
      const item = (nextDueDate: string) =>
        recurringItem({ leadDays: 0, nextDueDate });
      expect(status(item("2026-12-12"))).toBe("normal");
      expect(status(item(TODAY))).toBe("due_soon");
      expect(status(item("2026-12-10"))).toBe("overdue");
    });

    it("a passport with 1 year lead, due in 300 days, is due soon", () => {
      const passport = recurringItem({
        leadDays: 365,
        nextDueDate: addDays(TODAY, 300),
      });
      expect(computeStatus(passport, TODAY)).toEqual({
        status: "due_soon",
        daysLeft: 300,
      });
    });
  });

  describe("d counts calendar days across month ends and leap days", () => {
    it.each([
      ["2028-02-28", "2028-03-06", "due_soon", 7], // Feb 29 counted: d = N
      ["2028-02-28", "2028-03-07", "normal", 8],
      ["2026-02-28", "2026-03-07", "due_soon", 7], // no Feb 29: d = N
      ["2026-12-31", "2027-01-07", "due_soon", 7], // across a year end
    ])("today %s, due %s: %s", (today, due, expected, d) => {
      expect(
        computeStatus(recurringItem({ leadDays: 7, nextDueDate: due }), today),
      ).toEqual({ status: expected, daysLeft: d });
    });

    it("overdue counts back across a month end", () => {
      expect(
        computeStatus(
          recurringItem({ nextDueDate: "2026-02-28" }),
          "2026-03-08",
        ),
      ).toEqual({ status: "overdue", daysOverdue: 8 });
    });
  });

  describe("Taipei midnight decides which day is today", () => {
    // 15:59:59 UTC is 23:59:59 in Taipei on Dec 10; one second later is Dec 11.
    const beforeMidnight = todayInTaipei(new Date("2026-12-10T15:59:59Z"));
    const afterMidnight = todayInTaipei(new Date("2026-12-10T16:00:00Z"));

    it("an item due Dec 10 turns overdue at Taipei midnight", () => {
      const item = recurringItem({ leadDays: 0, nextDueDate: "2026-12-10" });
      expect(computeStatus(item, beforeMidnight)).toEqual({
        status: "due_soon",
        daysLeft: 0,
      });
      expect(computeStatus(item, afterMidnight)).toEqual({
        status: "overdue",
        daysOverdue: 1,
      });
    });

    it("an item due Dec 11 with N = 0 becomes due soon at Taipei midnight", () => {
      const item = recurringItem({ leadDays: 0, nextDueDate: "2026-12-11" });
      expect(computeStatus(item, beforeMidnight).status).toBe("normal");
      expect(computeStatus(item, afterMidnight).status).toBe("due_soon");
    });
  });

  describe("rejects invalid input", () => {
    it.each([-1, 1.5, Number.NaN])("lead days %d", (leadDays) => {
      expect(() => computeStatus(recurringItem({ leadDays }), TODAY)).toThrow(
        RangeError,
      );
    });

    it("lead days missing, even for a disabled item", () => {
      const item = recurringItem({ lifecycle: "disabled" });
      const missing = { ...item, leadDays: null as unknown as number };
      expect(() => computeStatus(missing, TODAY)).toThrow(RangeError);
    });

    it("an invalid today, even for a disabled item", () => {
      const item = recurringItem({ lifecycle: "disabled" });
      expect(() => computeStatus(item, "2026-12-32")).toThrow(RangeError);
    });
  });
});

describe("invariants", () => {
  const anyLead = fc.integer({ min: 0, max: 365 });
  const anyItem = fc.record({
    kind: fc.constantFrom("one_time" as const, "recurring" as const),
    recurrenceMode: fc.constantFrom(
      null,
      "fixed_due_date" as const,
      "completion_based" as const,
    ),
    intervalValue: fc.option(fc.integer({ min: 1, max: 24 }), { nil: null }),
    intervalUnit: fc.constantFrom(
      null,
      "day" as const,
      "week" as const,
      "month" as const,
      "year" as const,
    ),
    nextDueDate: fc.option(anyDay, { nil: null }),
    anchorDay: fc.constant(null),
    leadDays: anyLead,
    lifecycle: fc.constantFrom(
      "active" as const,
      "completed" as const,
      "disabled" as const,
    ),
    digestEnabled: fc.boolean(),
  });

  it("a disabled item is disabled whatever its other fields", () => {
    fc.assert(
      fc.property(anyItem, anyDay, (item, today) => {
        const disabled = { ...item, lifecycle: "disabled" as const };
        expect(computeStatus(disabled, today)).toEqual({
          status: "disabled",
        });
      }),
    );
  });

  it("an active scheduled item falls in exactly the range its d belongs to, with N its own lead days", () => {
    fc.assert(
      fc.property(
        anyDay,
        fc.integer({ min: -400, max: 400 }),
        anyLead,
        (today, d, lead) => {
          const item = recurringItem({
            leadDays: lead,
            nextDueDate: addDays(today, d),
          });
          const expected: ItemStatus =
            d < 0
              ? { status: "overdue", daysOverdue: -d }
              : d <= lead
                ? { status: "due_soon", daysLeft: d }
                : { status: "normal", daysLeft: d };
          expect(computeStatus(item, today)).toEqual(expected);
        },
      ),
    );
  });

  it("as days pass, an item only moves normal → due soon → overdue, never back", () => {
    const rank = { normal: 0, due_soon: 1, overdue: 2 } as const;
    fc.assert(
      fc.property(anyDay, anyDay, anyLead, (due, today, lead) => {
        const item = recurringItem({ leadDays: lead, nextDueDate: due });
        const now = computeStatus(item, today).status;
        const next = computeStatus(item, addDays(today, 1)).status;
        expect(rank[next as keyof typeof rank]).toBeGreaterThanOrEqual(
          rank[now as keyof typeof rank],
        );
      }),
    );
  });
});
