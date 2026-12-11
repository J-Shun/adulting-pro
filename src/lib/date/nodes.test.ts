import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { addDays } from "./calendar-day";
import { evaluateNode } from "./nodes";
import { anyDay } from "./test-arbitraries";
import { oneTimeItem, recurringItem } from "./test-items";
import type { DateEngineItem, DigestNode } from "./types";

const TODAY = "2026-12-11";
const DEFAULT_LEAD = 7;

/**
 * Runs the digest day by day from `from` to `to` (inclusive) and returns
 * the days a node fired on, as { "YYYY-MM-DD": node }.
 */
function simulate(
  item: DateEngineItem,
  from: string,
  to: string,
  leadDaysDefault = DEFAULT_LEAD,
): Record<string, DigestNode> {
  const fired: Record<string, DigestNode> = {};
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const node = evaluateNode(item, day, leadDaysDefault);
    if (node) fired[day] = node;
  }
  return fired;
}

describe("US-15 daily digest", () => {
  it("US-15-AC3 lead 7 days: listed once each at 7 days before, on the day, overdue day 1 and overdue day 8; never from day 9 on", () => {
    const item = recurringItem({ leadDays: 7, nextDueDate: "2026-12-31" });
    expect(simulate(item, "2026-11-01", "2027-02-28")).toEqual({
      "2026-12-24": "lead",
      "2026-12-31": "due",
      "2027-01-01": "overdue_1",
      "2027-01-08": "overdue_8",
    });
  });
});

describe("US-13 tax reminder", () => {
  it("US-13-AC3 lead 'on the day', due May 1: in the digest on May 1, nothing on Apr 24", () => {
    const tax = recurringItem({
      intervalValue: 1,
      intervalUnit: "year",
      nextDueDate: "2027-05-01",
      anchorDay: 1,
      leadDays: 0,
    });
    expect(evaluateNode(tax, "2027-05-01", DEFAULT_LEAD)).toBe("due");
    expect(evaluateNode(tax, "2027-04-24", DEFAULT_LEAD)).toBeNull();
  });
});

describe("evaluateNode", () => {
  const node = (item: DateEngineItem, today = TODAY) =>
    evaluateNode(item, today, DEFAULT_LEAD);

  it.each([
    [7, "2026-12-18", "lead"], // d = N
    [7, "2026-12-17", null], // d = N − 1: due soon but no node
    [7, "2026-12-19", null], // d = N + 1
    [1, "2026-12-12", "lead"], // smallest N with a lead node
    [0, "2026-12-11", "due"], // N = 0: the due day is the only notice
    [0, "2026-12-12", null],
    [7, "2026-12-11", "due"], // d = 0
    [7, "2026-12-10", "overdue_1"], // d = −1
    [7, "2026-12-09", null], // d = −2
    [7, "2026-12-03", "overdue_8"], // d = −8
    [7, "2026-12-02", null], // d = −9: the digest has stopped
    [365, "2027-12-11", "lead"], // 1-year lead
  ] as const)("N = %i, due %s → %s", (leadDays, due, expected) => {
    expect(node(recurringItem({ leadDays, nextDueDate: due }))).toBe(expected);
  });

  it("uses the user's default lead days when the item has none", () => {
    const item = recurringItem({ leadDays: null, nextDueDate: "2026-12-25" });
    expect(evaluateNode(item, TODAY, 14)).toBe("lead");
    expect(evaluateNode(item, TODAY, 7)).toBeNull();
  });

  it("a one-time item gets the same nodes", () => {
    expect(node(oneTimeItem({ nextDueDate: TODAY }))).toBe("due");
  });

  it("the day after an item became due is overdue day 1, even if it was created after that day's digest", () => {
    // Created at 10:00 on its due day, after the 08:00 digest: the "due" node
    // is simply missed, and the next day's run finds overdue_1.
    const item = recurringItem({ nextDueDate: "2026-12-10" });
    expect(node(item, "2026-12-11")).toBe("overdue_1");
  });

  it("counts d in calendar days across a leap day", () => {
    const item = recurringItem({ leadDays: 7, nextDueDate: "2028-03-06" });
    expect(node(item, "2028-02-28")).toBe("lead"); // Feb 29 counted
  });

  describe("never fires for", () => {
    it.each([
      [
        "a disabled item",
        recurringItem({ lifecycle: "disabled", nextDueDate: TODAY }),
      ],
      [
        "a completed one-time item",
        oneTimeItem({ lifecycle: "completed", nextDueDate: TODAY }),
      ],
      [
        "a recurring item marked completed (invalid data)",
        recurringItem({ lifecycle: "completed", nextDueDate: TODAY }),
      ],
      ["an item with email off", recurringItem({ emailEnabled: false })],
      ["an item with no date", recurringItem({ nextDueDate: null })],
      [
        "a recurring item with no interval",
        recurringItem({ intervalValue: null, intervalUnit: null }),
      ],
    ])("%s", (_, item) => {
      expect(node(item)).toBeNull();
    });
  });

  it("rejects invalid input even for an item it would skip", () => {
    const disabled = recurringItem({ lifecycle: "disabled" });
    expect(() => evaluateNode(disabled, "2026-02-30", 7)).toThrow(RangeError);
    expect(() => evaluateNode(disabled, TODAY, -1)).toThrow(RangeError);
  });
});

describe("invariants", () => {
  const anyLead = fc.integer({ min: 0, max: 365 });

  /** The node the rules give for d and N, written straight from PRD 7. */
  function expectedNode(d: number, n: number): DigestNode | null {
    if (d === 0) return "due";
    if (d === n && n >= 1) return "lead";
    if (d === -1) return "overdue_1";
    if (d === -8) return "overdue_8";
    return null;
  }

  it("fires exactly when d is N (N ≥ 1), 0, −1 or −8", () => {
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
          expect(evaluateNode(item, today, DEFAULT_LEAD)).toBe(
            expectedNode(d, lead),
          );
        },
      ),
    );
  });

  it("over an item's whole life, each node fires once, in order", () => {
    fc.assert(
      fc.property(anyDay, anyLead, (due, lead) => {
        const item = recurringItem({ leadDays: lead, nextDueDate: due });
        const fired = simulate(item, addDays(due, -lead - 3), addDays(due, 30));
        const expected = lead >= 1 ? ["lead"] : [];
        expected.push("due", "overdue_1", "overdue_8");
        // Object keys keep insertion order, which is day order here.
        expect(Object.values(fired)).toEqual(expected);
      }),
      { numRuns: 50 },
    );
  });
});
