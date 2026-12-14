import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { maintenanceItems } from "@/db/schema";
import type { CreateReminderInput } from "@/features/reminders/schemas";
import { completeReminder } from "@/features/reminders/server/completion";
import { disableReminder } from "@/features/reminders/server/lifecycle";
import type { ReminderResponse } from "@/features/reminders/types";
import { addDays, evaluateNode } from "@/lib/date";
import {
  apiRequest,
  bodyOf,
  errorOf,
  routeContext,
} from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { freezeToday, TODAY } from "@/test/api/test-today";
import { itemOf, storedItem, storedLogs } from "@/test/db/test-reminders";
import type { TestUser } from "@/test/db/test-users";

import { POST } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

freezeToday();

beforeEach(() => {
  signOut();
});

const enable = (id: string, body?: unknown) =>
  POST(
    apiRequest(`/api/reminders/${id}/enable`, { method: "POST", body }),
    routeContext({ id }),
  );

async function enabled(id: string, nextDueDate: string | null) {
  const response = await enable(id, { nextDueDate });
  expect(response.status).toBe(200);
  return (await bodyOf<ReminderResponse>(response)).item;
}

async function disabledItem(
  owner: TestUser,
  input: CreateReminderInput,
  stored: Partial<typeof maintenanceItems.$inferInsert> = {},
) {
  const item = await itemOf(owner, input);
  const [row] = await db
    .update(maintenanceItems)
    .set({ lifecycle: "disabled", ...stored })
    .where(eq(maintenanceItems.id, item.id))
    .returning();
  return row!;
}

const monthly: CreateReminderInput = {
  title: "月底繳費",
  kind: "recurring",
  intervalValue: 1,
  intervalUnit: "month",
  nextDueDate: "2026-03-31",
};

describe("POST /api/reminders/[id]/enable", () => {
  it("US-08-AC3 reopens a completed one-time item only with a due date", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, {
      title: "換護照",
      nextDueDate: "2026-04-20",
    });
    const { log } = await completeReminder(owner.id, item.id, {
      completedOn: TODAY,
      expectedDueDate: undefined,
    });

    for (const body of [undefined, { nextDueDate: null }]) {
      const response = await enable(item.id, body);
      expect(response.status).toBe(422);
      expect((await errorOf(response)).fieldErrors).toHaveProperty(
        "nextDueDate",
      );
    }
    expect((await storedItem(item.id))?.lifecycle).toBe("completed");

    expect(await enabled(item.id, "2026-06-15")).toMatchObject({
      lifecycle: "active",
      nextDueDate: "2026-06-15",
      anchorDay: 15,
      status: { status: "normal" },
      canComplete: true,
    });
    // The earlier completion stays in the history.
    expect(await storedLogs(item.id)).toEqual([log]);
  });

  it("US-09-AC2 re-enables only with a confirmed due date, without catching up on missed reminders", async () => {
    const owner = await signInAsNewUser();
    // Due in 3 days: its "7 days before" reminder came and went while the
    // item was disabled.
    const dueDate = addDays(TODAY, 3);
    const item = await disabledItem(owner, {
      ...monthly,
      nextDueDate: dueDate,
      leadDays: 7,
    });

    expect((await enable(item.id)).status).toBe(422);
    expect(await storedItem(item.id)).toEqual(item);

    const active = await enabled(item.id, dueDate);
    expect(active.status).toEqual({ status: "due_soon", daysLeft: 3 });
    expect(evaluateNode(active, TODAY, 7)).toBeNull();
    // The next reminder is the one still ahead.
    expect(evaluateNode(active, dueDate, 7)).toBe("due");
  });

  it("keeps the anchor day for the same date and resets it for a new one", async () => {
    const owner = await signInAsNewUser();
    // Anchored on the 31st, currently due on the last day of April.
    const stored = { nextDueDate: "2026-04-30" };
    const same = await disabledItem(owner, monthly, stored);
    const changed = await disabledItem(owner, monthly, stored);

    expect((await enabled(same.id, "2026-04-30")).anchorDay).toBe(31);
    expect((await enabled(changed.id, "2026-05-15")).anchorDay).toBe(15);
  });

  it("re-enables an item that still has no interval, as needs setup", async () => {
    const owner = await signInAsNewUser();
    const item = await disabledItem(owner, {
      title: "換濾網",
      kind: "recurring",
    });

    expect((await enabled(item.id, "2026-05-01")).status).toEqual({
      status: "needs_setup",
    });
  });

  it("takes no date only for an item that was disabled without one", async () => {
    const owner = await signInAsNewUser();
    const before = await itemOf(owner, { ...monthly, nextDueDate: null });
    await disableReminder(owner.id, before.id);
    const dated = await disabledItem(owner, monthly);

    expect((await enabled(before.id, null)).status).toEqual({
      status: "needs_setup",
    });
    expect(await storedItem(before.id)).toEqual({
      ...before,
      updatedAt: expect.any(Date),
    });

    const response = await enable(dated.id, { nextDueDate: null });
    expect(response.status).toBe(422);
    expect((await errorOf(response)).fieldErrors).toHaveProperty("nextDueDate");
    expect(await storedItem(dated.id)).toEqual(dated);
  });

  it("refuses an active item and keeps its date", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, monthly);

    const response = await enable(item.id, { nextDueDate: "2026-09-01" });

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("conflict");
    expect(await storedItem(item.id)).toEqual(item);
  });

  it("answers 404 for someone else's item and 401 without a session", async () => {
    const owner = await signInAsNewUser();
    const item = await disabledItem(owner, monthly);
    const body = { nextDueDate: "2026-05-01" };

    await signInAsNewUser();
    expect((await enable(item.id, body)).status).toBe(404);
    signOut();
    expect((await enable(item.id, body)).status).toBe(401);

    expect(await storedItem(item.id)).toEqual(item);
  });
});
