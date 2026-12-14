import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { maintenanceItems, maintenanceLogs } from "@/db/schema";
import { db } from "@/db";
import type { CreateReminderInput } from "@/features/reminders/schemas";
import { updateReminderRow } from "@/features/reminders/server/queries";
import type { CompleteReminderResponse } from "@/features/reminders/types";
import {
  apiRequest,
  bodyOf,
  errorOf,
  routeContext,
} from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { freezeToday, NOW, TODAY } from "@/test/api/test-today";
import { itemOf, storedItem, storedLogs } from "@/test/db/test-reminders";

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
afterEach(() => {
  vi.setSystemTime(NOW);
});

const complete = (id: string, body?: unknown) =>
  POST(
    apiRequest(`/api/reminders/${id}/complete`, { method: "POST", body }),
    routeContext({ id }),
  );

async function completed(id: string, body?: unknown) {
  const response = await complete(id, body);
  expect(response.status).toBe(200);
  return bodyOf<CompleteReminderResponse>(response);
}

const rent: CreateReminderInput = {
  title: "繳房租",
  kind: "recurring",
  recurrenceMode: "fixed_due_date",
  intervalValue: 1,
  intervalUnit: "month",
  nextDueDate: "2026-03-01",
};

const airFilter: CreateReminderInput = {
  title: "換冷氣濾網",
  kind: "recurring",
  recurrenceMode: "completion_based",
  intervalValue: 3,
  intervalUnit: "month",
};

describe("POST /api/reminders/[id]/complete", () => {
  it("US-07-AC1 completes today with no body, accepts a past day and rejects a future one", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, airFilter);

    expect((await completed(item.id)).log.completedOn).toBe(TODAY);
    expect(
      (await completed(item.id, { completedOn: "2026-04-01" })).log.completedOn,
    ).toBe("2026-04-01");

    const before = await storedItem(item.id);
    const future = await complete(item.id, { completedOn: "2026-04-11" });
    expect(future.status).toBe(422);
    expect((await errorOf(future)).fieldErrors).toHaveProperty("completedOn");
    expect(await storedItem(item.id)).toEqual(before);
    expect(await storedLogs(item.id)).toHaveLength(2);
  });

  it("US-07-AC2 a completed one-time item is done, with no next due date", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, {
      title: "換護照",
      nextDueDate: "2026-04-20",
    });

    const body = await completed(item.id);

    expect(body.item).toMatchObject({
      lifecycle: "completed",
      status: { status: "completed" },
      canComplete: false,
    });
    expect(body.log).toMatchObject({
      dueBefore: "2026-04-20",
      dueAfter: null,
    });
    expect((await complete(item.id)).status).toBe(409);
    expect(await storedLogs(item.id)).toHaveLength(1);
  });

  it("US-07-AC5 refuses items that need setup, except completion_based ones missing only the date", async () => {
    const owner = await signInAsNewUser();
    const needsSetup = [
      await itemOf(owner, { title: "單次，沒有日期" }),
      await itemOf(owner, { ...rent, nextDueDate: null }),
      await itemOf(owner, {
        ...airFilter,
        intervalValue: null,
        intervalUnit: null,
        nextDueDate: TODAY,
      }),
    ];
    for (const item of needsSetup) {
      const response = await complete(item.id);
      expect(response.status).toBe(409);
      expect(await errorOf(response)).toEqual({
        code: "conflict",
        message: "請先完成設定，才能標記完成",
      });
      expect(await storedItem(item.id)).toEqual(item);
      expect(await storedLogs(item.id)).toEqual([]);
    }

    const onlyDateMissing = await itemOf(owner, airFilter);
    const body = await completed(onlyDateMissing.id);
    expect(body.item).toMatchObject({
      nextDueDate: "2026-07-10",
      anchorDay: 10,
      status: { status: "normal" },
    });
    expect(body.log).toMatchObject({
      dueBefore: null,
      dueAfter: "2026-07-10",
    });
  });

  it("US-07-AC6 adds one log per completion and leaves earlier logs unchanged", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);

    await completed(item.id);
    const [first] = await storedLogs(item.id);
    await completed(item.id);

    const logs = await storedLogs(item.id);
    expect(logs).toHaveLength(2);
    expect(logs[0]).toEqual(first);
    expect(
      logs.map(({ dueBefore, dueAfter }) => [dueBefore, dueAfter]),
    ).toEqual([
      ["2026-03-01", "2026-04-01"],
      ["2026-04-01", "2026-05-01"],
    ]);
  });

  it("stores the user's own next due date when the computed one has passed", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent); // Due Mar 1, so next Apr 1.

    const body = await completed(item.id, { nextDueDate: "2026-05-05" });

    expect(body.item).toMatchObject({
      nextDueDate: "2026-05-05",
      anchorDay: 5,
    });
    expect(body.log).toMatchObject({
      dueBefore: "2026-03-01",
      dueAfter: "2026-05-05",
    });
  });

  it.each([
    ["the computed one is not overdue", "2026-03-15", "2026-05-05"],
    ["it is not after the date just completed", "2026-03-01", "2026-03-01"],
  ])(
    "refuses the user's own next due date when %s",
    async (_name, dueBefore, nextDueDate) => {
      const owner = await signInAsNewUser();
      const item = await itemOf(owner, { ...rent, nextDueDate: dueBefore });

      const response = await complete(item.id, { nextDueDate });

      expect(response.status).toBe(422);
      expect((await errorOf(response)).fieldErrors).toHaveProperty(
        "nextDueDate",
      );
      expect(await storedItem(item.id)).toEqual(item);
      expect(await storedLogs(item.id)).toEqual([]);
    },
  );

  it("records the anchor day the completion replaced", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, {
      ...airFilter,
      nextDueDate: "2026-03-31",
    });

    const body = await completed(item.id);

    expect(body.item.anchorDay).toBe(10);
    const [log] = await storedLogs(item.id);
    expect(log?.anchorDayBefore).toBe(31);
  });

  it("uses the Taipei day just after midnight, when UTC is still on the day before", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, airFilter);
    vi.setSystemTime(new Date("2026-04-10T16:30:00Z")); // 00:30 on the 11th

    expect((await completed(item.id)).log.completedOn).toBe("2026-04-11");
  });

  it("rolls the log back when updating the item fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);
    let logsInsideTransaction = 0;
    vi.mocked(updateReminderRow).mockImplementationOnce(async (tx) => {
      const logs = await tx
        .select()
        .from(maintenanceLogs)
        .where(eq(maintenanceLogs.itemId, item.id));
      logsInsideTransaction = logs.length;
      throw new Error("update failed");
    });

    const response = await complete(item.id);

    expect(response.status).toBe(500);
    // The log had been written, and is gone again.
    expect(logsInsideTransaction).toBe(1);
    expect(await storedLogs(item.id)).toEqual([]);
    expect(await storedItem(item.id)).toEqual(item);
    logged.mockRestore();
  });

  it("runs simultaneous completions one after the other, losing neither", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);

    const responses = await Promise.all([
      complete(item.id),
      complete(item.id),
      complete(item.id),
    ]);

    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 200,
    ]);
    // Ordered by created_at, each log starts where the one before it ended.
    expect(
      (await storedLogs(item.id)).map((log) => [log.dueBefore, log.dueAfter]),
    ).toEqual([
      ["2026-03-01", "2026-04-01"],
      ["2026-04-01", "2026-05-01"],
      ["2026-05-01", "2026-06-01"],
    ]);
    expect((await storedItem(item.id))?.nextDueDate).toBe("2026-06-01");
  });

  it("completes only one period when the same request is sent twice", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);
    const body = { expectedDueDate: "2026-03-01" };

    const responses = await Promise.all([
      complete(item.id, body),
      complete(item.id, body),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
    expect((await storedItem(item.id))?.nextDueDate).toBe("2026-04-01");
    expect(await storedLogs(item.id)).toHaveLength(1);

    // Paying the next period on the same day is fine once the user has seen
    // the new due date.
    await completed(item.id, { expectedDueDate: "2026-04-01" });
    expect((await storedItem(item.id))?.nextDueDate).toBe("2026-05-01");
  });

  it("guards an item that had no due date yet with an expected null", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, airFilter);

    await completed(item.id, { expectedDueDate: null });
    const again = await complete(item.id, { expectedDueDate: null });

    expect(again.status).toBe(409);
    expect(await storedLogs(item.id)).toHaveLength(1);
  });

  it("orders logs by when they were written, not by when their transaction began", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);
    // The slow request begins its transaction, then a whole other completion
    // runs before it gets to lock the item.
    const transaction = db.transaction.bind(db);
    vi.spyOn(db, "transaction").mockImplementationOnce((change) =>
      transaction(async (tx) => {
        await tx.execute(sql`select now()`);
        await completed(item.id, { completedOn: "2026-04-01" });
        return change(tx);
      }),
    );

    await completed(item.id, { completedOn: "2026-04-02" });

    expect((await storedLogs(item.id)).map((log) => log.completedOn)).toEqual([
      "2026-04-01",
      "2026-04-02",
    ]);
  });

  it("refuses a disabled item", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);
    await db
      .update(maintenanceItems)
      .set({ lifecycle: "disabled" })
      .where(eq(maintenanceItems.id, item.id));

    expect((await complete(item.id)).status).toBe(409);
    expect(await storedLogs(item.id)).toEqual([]);
  });

  it("answers 404 for someone else's item and 401 without a session", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);

    await signInAsNewUser();
    expect((await complete(item.id)).status).toBe(404);
    signOut();
    expect((await complete(item.id)).status).toBe(401);

    expect(await storedItem(item.id)).toEqual(item);
    expect(await storedLogs(item.id)).toEqual([]);
  });
});
