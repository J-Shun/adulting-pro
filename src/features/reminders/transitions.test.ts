import { describe, expect, it } from "vitest";

import { reminderDto } from "@/test/api/test-reminder-dto";

import {
  canReplaceNextDue,
  completeItem,
  completionResult,
  undoItem,
} from "./transitions";

const TODAY = "2026-04-10";

const rent = reminderDto({ nextDueDate: "2026-01-31", anchorDay: 31 });

describe("completeItem", () => {
  it("moves a recurring reminder on and recomputes its status", () => {
    const done = completeItem(
      reminderDto({ nextDueDate: "2026-04-08", anchorDay: 8 }),
      { completedOn: TODAY },
      TODAY,
      7,
    );

    expect(done).toMatchObject({
      nextDueDate: "2026-05-08",
      status: { status: "normal", daysLeft: 28 },
      canComplete: true,
    });
  });

  it("closes a one-time reminder, which cannot be completed again", () => {
    const done = completeItem(
      reminderDto({
        kind: "one_time",
        recurrenceMode: null,
        intervalValue: null,
        intervalUnit: null,
        nextDueDate: "2026-04-20",
      }),
      { completedOn: TODAY },
      TODAY,
      7,
    );

    expect(done).toMatchObject({
      lifecycle: "completed",
      nextDueDate: "2026-04-20",
      status: { status: "completed" },
      canComplete: false,
    });
  });
});

describe("completionResult", () => {
  it("makes the user's own next due date the anchor", () => {
    expect(
      completionResult(rent, { completedOn: TODAY, nextDueDate: "2026-05-05" }),
    ).toEqual({ lifecycle: "active", nextDueDate: "2026-05-05", anchorDay: 5 });
  });

  it("keeps the anchor when the user leaves the computed date", () => {
    expect(
      completionResult(rent, { completedOn: TODAY, nextDueDate: "2026-02-28" }),
    ).toEqual({
      lifecycle: "active",
      nextDueDate: "2026-02-28",
      anchorDay: 31,
    });
  });
});

describe("canReplaceNextDue", () => {
  const allowed = (item: typeof rent, completedOn = TODAY) =>
    canReplaceNextDue(item, completionResult(item, { completedOn }), TODAY);

  it("allows it only when the next period is overdue too", () => {
    expect(allowed({ ...rent, nextDueDate: "2026-03-09", anchorDay: 9 })).toBe(
      true,
    );
    // Due today is not overdue.
    expect(allowed({ ...rent, nextDueDate: "2026-03-10", anchorDay: 10 })).toBe(
      false,
    );
  });

  it("never allows it when counting from the completion date", () => {
    const filter = { ...rent, recurrenceMode: "completion_based" as const };

    expect(allowed(filter, "2026-01-01")).toBe(false);
  });
});

describe("undoItem", () => {
  it("brings back the due date and status from before", () => {
    const before = reminderDto({
      nextDueDate: "2026-04-08",
      anchorDay: 8,
      status: { status: "overdue", daysOverdue: 2 },
    });
    const done = completeItem(before, { completedOn: TODAY }, TODAY, 7);

    expect(undoItem(done, { dueBefore: "2026-04-08" }, TODAY, 7)).toEqual(
      before,
    );
  });

  it("returns an item without a date to needs setup", () => {
    const filter = reminderDto({
      recurrenceMode: "completion_based",
      nextDueDate: "2026-05-10",
    });

    expect(undoItem(filter, { dueBefore: null }, TODAY, 7)).toMatchObject({
      nextDueDate: null,
      status: { status: "needs_setup" },
      canComplete: true,
    });
  });
});
