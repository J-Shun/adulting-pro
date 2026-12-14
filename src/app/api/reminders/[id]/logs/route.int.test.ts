import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { maintenanceItems } from "@/db/schema";
import { completeReminder } from "@/features/reminders/server/completion";
import type { ReminderLogsResponse } from "@/features/reminders/types";
import { apiRequest, bodyOf, routeContext } from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { freezeToday } from "@/test/api/test-today";
import { itemOf } from "@/test/db/test-reminders";

import { GET } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

freezeToday();

beforeEach(() => {
  signOut();
});

const getLogs = (id: string) =>
  GET(apiRequest(`/api/reminders/${id}/logs`), routeContext({ id }));

async function logsOf(id: string) {
  const response = await getLogs(id);
  expect(response.status).toBe(200);
  return bodyOf<ReminderLogsResponse>(response);
}

async function rentOfNewUser() {
  const owner = await signInAsNewUser();
  const item = await itemOf(owner, {
    title: "繳房租",
    kind: "recurring",
    recurrenceMode: "fixed_due_date",
    intervalValue: 1,
    intervalUnit: "month",
    nextDueDate: "2026-02-01",
  });
  return { owner, item };
}

describe("GET /api/reminders/[id]/logs", () => {
  it("lists every completion, the last one entered first", async () => {
    const { owner, item } = await rentOfNewUser();
    // The second completion fills in an earlier day than the first.
    for (const completedOn of ["2026-04-05", "2026-03-20"]) {
      await completeReminder(owner.id, item.id, {
        completedOn,
        expectedDueDate: undefined,
      });
    }

    expect(await logsOf(item.id)).toEqual({
      logs: [
        {
          id: expect.any(String),
          completedOn: "2026-03-20",
          dueBefore: "2026-03-01",
          dueAfter: "2026-04-01",
        },
        {
          id: expect.any(String),
          completedOn: "2026-04-05",
          dueBefore: "2026-02-01",
          dueAfter: "2026-03-01",
        },
      ],
      canUndo: true,
    });
  });

  it("says when the latest can no longer be undone", async () => {
    const { owner, item } = await rentOfNewUser();
    await completeReminder(owner.id, item.id, {
      completedOn: "2026-04-05",
      expectedDueDate: undefined,
    });
    await db
      .update(maintenanceItems)
      .set({ lifecycle: "disabled" })
      .where(eq(maintenanceItems.id, item.id));

    const { logs, canUndo } = await logsOf(item.id);

    expect(logs).toHaveLength(1);
    expect(canUndo).toBe(false);
  });

  it("is empty for an item never completed", async () => {
    const { item } = await rentOfNewUser();

    expect(await logsOf(item.id)).toEqual({ logs: [], canUndo: false });
  });

  it("answers 404 for someone else's item or a bad id, and 401 without a session", async () => {
    const { item } = await rentOfNewUser();

    await signInAsNewUser();
    expect((await getLogs(item.id)).status).toBe(404);
    expect((await getLogs("nope")).status).toBe(404);
    signOut();
    expect((await getLogs(item.id)).status).toBe(401);
  });
});
