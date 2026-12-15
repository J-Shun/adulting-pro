import { describe, expect, it } from "vitest";

import { reminderDto } from "@/test/api/test-reminder-dto";

import type { ReminderDto } from "./types";
import {
  needingSetup,
  nextStop,
  stillNeedingSetup,
  walkthroughIds,
} from "./walkthrough";

function toSetUp(title: string, nextDueDate: string | null = null) {
  return reminderDto({
    title,
    nextDueDate,
    intervalValue: nextDueDate === null ? 1 : null,
    status: { status: "needs_setup" },
  });
}

const setUp = (item: ReminderDto): ReminderDto => ({
  ...item,
  status: { status: "normal", daysLeft: 30 },
});

describe("walkthroughIds", () => {
  it("takes the items needing setup in the section's order, undated first", () => {
    const dated = toSetUp("機車保養", "2026-03-01");
    const passport = toSetUp("護照效期");
    const rent = reminderDto({ title: "繳房租" });
    const disabled = reminderDto({
      title: "停用的",
      lifecycle: "disabled",
      status: { status: "disabled" },
    });

    expect(walkthroughIds([dated, rent, passport, disabled])).toEqual([
      passport.id,
      dated.id,
    ]);
  });

  it("is empty when nothing needs setting up", () => {
    expect(walkthroughIds([reminderDto()])).toEqual([]);
  });
});

describe("nextStop", () => {
  const [a, b, c] = [toSetUp("A"), toSetUp("B"), toSetUp("C")];
  const ids = [a.id, b.id, c.id];

  it("stops at the next item that still needs setting up", () => {
    expect(nextStop(ids, 0, [a, b, c])).toBe(0);
    expect(nextStop(ids, 1, [a, b, c])).toBe(1);
  });

  it("passes over items deleted, disabled or set up elsewhere", () => {
    const disabledB = {
      ...b,
      lifecycle: "disabled" as const,
      status: { status: "disabled" as const },
    };

    expect(nextStop(ids, 0, [b, c])).toBe(1);
    expect(nextStop(ids, 1, [a, disabledB, c])).toBe(2);
    expect(nextStop(ids, 0, [setUp(a), setUp(b), c])).toBe(2);
  });

  it("is null at the end of the round", () => {
    expect(nextStop(ids, 3, [a, b, c])).toBeNull();
    expect(nextStop(ids, 1, [a, setUp(b)])).toBeNull();
    expect(nextStop([], 0, [a])).toBeNull();
  });
});

describe("counting what is left", () => {
  it("counts only the given items still needing setup", () => {
    const [a, b, c] = [toSetUp("A"), toSetUp("B"), toSetUp("C")];
    const older = toSetUp("之前的");

    expect(stillNeedingSetup([a.id, b.id, c.id], [a, setUp(b), older])).toBe(1);
    expect(needingSetup([a, setUp(b), older])).toBe(2);
  });
});
