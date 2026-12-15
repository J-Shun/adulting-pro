import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  addDays,
  diffDays,
  evaluateNode,
  type DateEngineItem,
} from "@/lib/date";
import { anyDay } from "@/lib/date/test-arbitraries";
import { oneTimeItem, recurringItem } from "@/lib/date/test-items";

import { digestNodesFor, upcomingPreview, type DigestItem } from "./plan";

const TODAY = "2026-12-11";
const DEFAULT_LEAD = 7;

/** A monthly item due `daysFromToday` days after `today`. */
function dueIn(
  id: string,
  daysFromToday: number,
  overrides: Partial<DateEngineItem> = {},
  today = TODAY,
): DigestItem {
  const nextDueDate = addDays(today, daysFromToday);
  return {
    ...recurringItem({
      nextDueDate,
      anchorDay: Number(nextDueDate.slice(8)),
      ...overrides,
    }),
    id,
  };
}

const nodes = (items: DigestItem[], today = TODAY) =>
  digestNodesFor(items, today, DEFAULT_LEAD);

const preview = (items: DigestItem[], exclude: string[] = [], today = TODAY) =>
  upcomingPreview(items, today, DEFAULT_LEAD, new Set(exclude)).map(
    (item) => item.id,
  );

describe("US-15 daily digest", () => {
  it("US-15-AC5 the 3-day preview lists items due in 1 to 3 days that are not in today's section, and does not stop their due-day reminder", () => {
    const items = [
      dueIn("today", 0),
      dueIn("in-1", 1),
      dueIn("in-3", 3),
      dueIn("in-4", 4),
      dueIn("lead-in-2", 2, { leadDays: 2 }),
    ];

    const today = nodes(items);
    expect(today.map((node) => node.itemId)).toEqual(["today", "lead-in-2"]);
    // "lead-in-2" hits its lead node today, so it is not previewed as well.
    expect(
      preview(
        items,
        today.map((node) => node.itemId),
      ),
    ).toEqual(["in-1", "in-3"]);

    // Being previewed wrote nothing: on its due day it is still listed.
    expect(nodes(items, addDays(TODAY, 3))).toContainEqual({
      itemId: "in-3",
      dueDate: addDays(TODAY, 3),
      node: "due",
    });
  });
});

describe("digestNodesFor", () => {
  it("returns each item's node with the due date it fired for", () => {
    expect(
      nodes([
        dueIn("lead", 7),
        dueIn("due", 0),
        dueIn("overdue-1", -1),
        dueIn("overdue-8", -8),
        dueIn("quiet", 5),
      ]),
    ).toEqual([
      { itemId: "lead", dueDate: "2026-12-18", node: "lead" },
      { itemId: "due", dueDate: "2026-12-11", node: "due" },
      { itemId: "overdue-1", dueDate: "2026-12-10", node: "overdue_1" },
      { itemId: "overdue-8", dueDate: "2026-12-03", node: "overdue_8" },
    ]);
  });

  it("skips disabled, completed, email-off and needs-setup items", () => {
    expect(
      nodes([
        dueIn("disabled", 0, { lifecycle: "disabled" }),
        dueIn("email-off", 0, { emailEnabled: false }),
        { ...oneTimeItem({ lifecycle: "completed" }), id: "completed" },
        dueIn("no-interval", 0, { intervalValue: null, intervalUnit: null }),
        { ...oneTimeItem({ nextDueDate: null }), id: "no-date" },
      ]),
    ).toEqual([]);
  });

  it("agrees with evaluateNode for any item and any day", () => {
    fc.assert(
      fc.property(
        anyDay,
        fc.integer({ min: -400, max: 400 }),
        fc.constantFrom(null, 0, 7, 14, 30),
        (today, offset, leadDays) => {
          const item = dueIn("x", offset, { leadDays }, today);
          const expected = evaluateNode(item, today, DEFAULT_LEAD);
          expect(nodes([item], today)).toEqual(
            expected
              ? [{ itemId: "x", dueDate: item.nextDueDate, node: expected }]
              : [],
          );
        },
      ),
    );
  });
});

describe("upcomingPreview", () => {
  it("sorts the soonest first", () => {
    expect(preview([dueIn("c", 3), dueIn("a", 1), dueIn("b", 2)])).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("leaves out disabled, completed, email-off, needs-setup and overdue items", () => {
    expect(
      preview([
        dueIn("disabled", 1, { lifecycle: "disabled" }),
        dueIn("email-off", 1, { emailEnabled: false }),
        {
          ...oneTimeItem({ lifecycle: "completed", nextDueDate: "2026-12-12" }),
          id: "completed",
        },
        dueIn("no-interval", 1, { intervalValue: null, intervalUnit: null }),
        dueIn("overdue", -1),
        dueIn("today", 0),
      ]),
    ).toEqual([]);
  });

  it("includes items whose lead window is shorter than the preview (normal status)", () => {
    expect(preview([dueIn("on-the-day", 2, { leadDays: 0 })])).toEqual([
      "on-the-day",
    ]);
  });

  it("only ever lists items due 1 to 3 days ahead, never one in today's section", () => {
    fc.assert(
      fc.property(
        anyDay,
        fc.array(fc.integer({ min: -10, max: 10 }), { maxLength: 8 }),
        (today, offsets) => {
          const items = offsets.map((offset, index) =>
            dueIn(String(index), offset, {}, today),
          );
          const inToday = new Set(
            digestNodesFor(items, today, DEFAULT_LEAD).map((n) => n.itemId),
          );
          for (const item of upcomingPreview(
            items,
            today,
            DEFAULT_LEAD,
            inToday,
          )) {
            const d = diffDays(item.nextDueDate!, today);
            expect(d).toBeGreaterThanOrEqual(1);
            expect(d).toBeLessThanOrEqual(3);
            expect(inToday.has(item.id)).toBe(false);
          }
        },
      ),
    );
  });
});
