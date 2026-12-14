import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { maintenanceItems, maintenanceLogs } from "@/db/schema";
import type { CreateReminderInput } from "@/features/reminders/schemas";
import { completeReminder } from "@/features/reminders/server/completion";
import { updateReminderRow } from "@/features/reminders/server/queries";
import type {
  ReminderDetailResponse,
  ReminderResponse,
} from "@/features/reminders/types";
import {
  apiRequest,
  bodyOf,
  errorOf,
  routeContext,
} from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { freezeToday, TODAY } from "@/test/api/test-today";
import { itemOf, storedItem, storedLogs } from "@/test/db/test-reminders";

import { GET } from "../route";
import { POST } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

// The real query layer, except that updateReminderRow can be made to fail
// once, to check the transaction rolls back.
vi.mock("@/features/reminders/server/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/reminders/server/queries")
    >();
  return { ...actual, updateReminderRow: vi.fn(actual.updateReminderRow) };
});

freezeToday();

beforeEach(() => {
  signOut();
});

const undo = (id: string, body?: unknown) =>
  POST(
    apiRequest(`/api/reminders/${id}/undo`, { method: "POST", body }),
    routeContext({ id }),
  );

async function detailOf(id: string) {
  const response = await GET(
    apiRequest(`/api/reminders/${id}`),
    routeContext({ id }),
  );
  return bodyOf<ReminderDetailResponse>(response);
}

const rent: CreateReminderInput = {
  title: "繳房租",
  kind: "recurring",
  recurrenceMode: "fixed_due_date",
  intervalValue: 1,
  intervalUnit: "month",
  nextDueDate: "2026-03-31",
};

const airFilter: CreateReminderInput = {
  title: "換冷氣濾網",
  kind: "recurring",
  recurrenceMode: "completion_based",
  intervalValue: 3,
  intervalUnit: "month",
  nextDueDate: "2026-03-31",
};

const passport: CreateReminderInput = {
  title: "換護照",
  nextDueDate: "2026-04-20",
};

// An item owned by a new signed-in user, completed `times` times today.
async function completedItem(
  input: CreateReminderInput,
  times = 1,
  nextDueDate?: string,
) {
  const owner = await signInAsNewUser();
  const before = await itemOf(owner, input);
  const logs = [];
  for (let i = 0; i < times; i++) {
    const { log } = await completeReminder(owner.id, before.id, {
      completedOn: TODAY,
      nextDueDate,
    });
    logs.push(log);
  }
  return { owner, before, logs, latest: logs.at(-1)! };
}

async function expectRefused(itemId: string, logId: string) {
  const item = await storedItem(itemId);
  const logs = await storedLogs(itemId);

  const response = await undo(itemId, { logId });

  expect(response.status).toBe(409);
  expect((await errorOf(response)).code).toBe("conflict");
  expect(await storedItem(itemId)).toEqual(item);
  expect(await storedLogs(itemId)).toEqual(logs);
}

describe("POST /api/reminders/[id]/undo", () => {
  it("US-08-AC1 deletes the latest log and restores the item as it was before", async () => {
    // Every way of completing: fixed, completion_based (which re-anchors
    // from 31 to 10), completion_based without a date, and one-time.
    for (const input of [
      rent,
      airFilter,
      { ...airFilter, nextDueDate: null },
      passport,
    ]) {
      const { before, latest } = await completedItem(input);
      expect(await storedItem(before.id)).not.toMatchObject({
        lifecycle: before.lifecycle,
        nextDueDate: before.nextDueDate,
      });

      const response = await undo(before.id, { logId: latest.id });

      expect(response.status).toBe(200);
      const { item } = await bodyOf<ReminderResponse>(response);
      expect(item.nextDueDate).toBe(before.nextDueDate);
      expect(await storedItem(before.id)).toEqual({
        ...before,
        updatedAt: expect.any(Date),
      });
      expect(await storedLogs(before.id)).toEqual([]);
    }
  });

  it("also takes back a next due date the user chose", async () => {
    const overdueRent = { ...rent, nextDueDate: "2026-01-31" };
    const { before, latest } = await completedItem(
      overdueRent,
      1,
      "2026-05-05",
    );
    expect(await storedItem(before.id)).toMatchObject({
      nextDueDate: "2026-05-05",
      anchorDay: 5,
    });

    expect((await undo(before.id, { logId: latest.id })).status).toBe(200);

    expect(await storedItem(before.id)).toMatchObject({
      nextDueDate: "2026-01-31",
      anchorDay: 31,
    });
  });

  it("US-08-AC2 refuses any completion but the latest", async () => {
    const { before, logs, latest } = await completedItem(rent, 2);

    await expectRefused(before.id, logs[0]!.id);

    expect((await undo(before.id, { logId: latest.id })).status).toBe(200);
    expect(await storedLogs(before.id)).toEqual([logs[0]]);
  });

  it("undoes once when the same request is sent twice", async () => {
    const { before, logs, latest } = await completedItem(rent, 2);

    const responses = await Promise.all([
      undo(before.id, { logId: latest.id }),
      undo(before.id, { logId: latest.id }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
    expect(await storedLogs(before.id)).toEqual([logs[0]]);
  });

  it.each([
    ["recurring item's date was edited", rent, { nextDueDate: "2026-05-05" }],
    ["recurring item was disabled", rent, { lifecycle: "disabled" }],
    [
      "one-time item was reopened",
      passport,
      { lifecycle: "active", nextDueDate: "2026-06-01" },
    ],
    [
      "one-time item's date was edited",
      passport,
      { nextDueDate: "2026-06-01" },
    ],
  ] as const)("refuses when the %s since", async (_name, input, change) => {
    const { before, latest } = await completedItem(input);
    await db
      .update(maintenanceItems)
      .set(change)
      .where(eq(maintenanceItems.id, before.id));

    await expectRefused(before.id, latest.id);
    expect((await detailOf(before.id)).canUndo).toBe(false);
  });

  it("keeps edits to fields a completion does not touch", async () => {
    const { before, latest } = await completedItem(rent);
    await db
      .update(maintenanceItems)
      .set({ note: "改用轉帳" })
      .where(eq(maintenanceItems.id, before.id));

    expect((await undo(before.id, { logId: latest.id })).status).toBe(200);
    expect(await storedItem(before.id)).toMatchObject({
      note: "改用轉帳",
      nextDueDate: "2026-03-31",
    });
  });

  it("refuses a log of another item, and an item never completed", async () => {
    const { owner, latest } = await completedItem(rent);
    const other = await itemOf(owner, rent);

    await expectRefused(other.id, latest.id);
  });

  it("keeps the log when restoring the item fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { before, latest } = await completedItem(rent);
    const completed = await storedItem(before.id);
    let logsInsideTransaction = -1;
    vi.mocked(updateReminderRow).mockImplementationOnce(async (tx) => {
      const logs = await tx
        .select()
        .from(maintenanceLogs)
        .where(eq(maintenanceLogs.itemId, before.id));
      logsInsideTransaction = logs.length;
      throw new Error("update failed");
    });

    expect((await undo(before.id, { logId: latest.id })).status).toBe(500);

    // The log had been deleted, and is back.
    expect(logsInsideTransaction).toBe(0);
    expect(await storedLogs(before.id)).toEqual([latest]);
    expect(await storedItem(before.id)).toEqual(completed);
    logged.mockRestore();
  });

  it("answers 422 without a log id, 404 for someone else's item and 401 without a session", async () => {
    const { before, latest } = await completedItem(rent);
    const body = { logId: latest.id };

    expect((await undo(before.id)).status).toBe(422);
    await signInAsNewUser();
    expect((await undo(before.id, body)).status).toBe(404);
    signOut();
    expect((await undo(before.id, body)).status).toBe(401);

    expect(await storedLogs(before.id)).toEqual([latest]);
  });
});

describe("GET /api/reminders/[id] latest completion", () => {
  it("returns the latest log and that it can be undone", async () => {
    const { before, latest } = await completedItem(rent, 2);

    expect(await detailOf(before.id)).toMatchObject({
      latestLog: {
        id: latest.id,
        completedOn: TODAY,
        dueBefore: "2026-04-30",
        dueAfter: "2026-05-31",
      },
      canUndo: true,
    });
  });

  it("returns no log for an item never completed", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);

    expect(await detailOf(item.id)).toMatchObject({
      latestLog: null,
      canUndo: false,
    });
  });
});
