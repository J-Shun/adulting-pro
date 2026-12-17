import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import {
  digestNodes,
  digests,
  maintenanceItems,
  maintenanceLogs,
} from "@/db/schema";
import type { CreateReminderInput } from "@/features/reminders/schemas";
import { completeReminder } from "@/features/reminders/server/completion";
import { enableReminder } from "@/features/reminders/server/lifecycle";
import type { ReminderResponse } from "@/features/reminders/types";
import {
  apiRequest,
  bodyOf,
  errorOf,
  routeContext,
} from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { freezeToday, TODAY } from "@/test/api/test-today";
import { itemOf, storedItem, storedLogs } from "@/test/db/test-reminders";

import { DELETE, GET, PATCH } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

freezeToday();

beforeEach(() => {
  signOut();
});

const path = (id: string) => `/api/reminders/${id}`;

const get = (id: string) => GET(apiRequest(path(id)), routeContext({ id }));

const patch = (id: string, body: unknown) =>
  PATCH(apiRequest(path(id), { method: "PATCH", body }), routeContext({ id }));

const remove = (id: string) =>
  DELETE(apiRequest(path(id), { method: "DELETE" }), routeContext({ id }));

async function patched(id: string, body: unknown) {
  const response = await patch(id, body);
  expect(response.status).toBe(200);
  return (await bodyOf<ReminderResponse>(response)).item;
}

const monthlyOn31st: CreateReminderInput = {
  title: "月底繳費",
  kind: "recurring",
  intervalValue: 1,
  intervalUnit: "month",
  nextDueDate: "2026-05-31",
};

describe("ownership", () => {
  it("answers 404 for someone else's item on every method, and leaves it untouched", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, { title: "A 的提醒" });
    await signInAsNewUser();

    for (const response of [
      await get(item.id),
      await patch(item.id, { title: "被改了" }),
      await remove(item.id),
    ]) {
      expect(response.status).toBe(404);
      expect((await errorOf(response)).code).toBe("not_found");
    }
    expect(await storedItem(item.id)).toEqual(item);
  });

  it("answers the same 404 for a missing id and a malformed one", async () => {
    await signInAsNewUser();

    for (const id of ["0b9f3c2e-5d1a-4f6b-8c7e-9a2d4b6f8e10", "not-a-uuid"]) {
      expect((await get(id)).status).toBe(404);
      expect((await patch(id, { title: "x" })).status).toBe(404);
      expect((await remove(id)).status).toBe(404);
    }
  });

  it("answers 401 without a session", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, { title: "x" });
    signOut();

    expect((await get(item.id)).status).toBe(401);
    expect((await patch(item.id, { title: "y" })).status).toBe(401);
    expect((await remove(item.id)).status).toBe(401);
    expect(await storedItem(item.id)).toEqual(item);
  });
});

describe("GET /api/reminders/[id]", () => {
  it("returns the item with its computed status", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, {
      title: "洗牙",
      nextDueDate: "2026-04-09",
    });

    const response = await get(item.id);

    expect(response.status).toBe(200);
    const body = await bodyOf<ReminderResponse>(response);
    expect(body.item).toMatchObject({
      id: item.id,
      title: "洗牙",
      status: { status: "overdue", daysOverdue: 1 },
    });
  });
});

describe("PATCH /api/reminders/[id]", () => {
  it("changes only the fields it is given", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, {
      title: "洗牙",
      note: "舊備註",
      leadDays: 14,
      digestEnabled: false,
    });

    const updated = await patched(item.id, { note: "新備註" });

    expect(updated).toMatchObject({
      title: "洗牙",
      note: "新備註",
      leadDays: 14,
      digestEnabled: false,
    });
  });

  it("resets the anchor day when the due date changes", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, monthlyOn31st);

    const updated = await patched(item.id, { nextDueDate: "2026-06-15" });

    expect(updated.anchorDay).toBe(15);
  });

  it("resets the anchor day from the current date when the interval changes", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, monthlyOn31st);
    // As after a completion: due Jun 30, still anchored on the 31st.
    await db
      .update(maintenanceItems)
      .set({ nextDueDate: "2026-06-30" })
      .where(eq(maintenanceItems.id, item.id));

    const updated = await patched(item.id, { intervalValue: 2 });

    expect(updated.anchorDay).toBe(30);
  });

  it("keeps the anchor day when the form sends the schedule back unchanged", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, monthlyOn31st);
    await db
      .update(maintenanceItems)
      .set({ nextDueDate: "2026-06-30" })
      .where(eq(maintenanceItems.id, item.id));

    const updated = await patched(item.id, {
      ...monthlyOn31st,
      nextDueDate: "2026-06-30",
      note: "只改備註",
    });

    expect(updated.anchorDay).toBe(31);
  });

  it("clearing the due date makes the item need setup again", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, monthlyOn31st);

    const updated = await patched(item.id, { nextDueDate: null });

    expect(updated.anchorDay).toBeNull();
    expect(updated.status).toEqual({ status: "needs_setup" });
  });

  it("checks the merged item, so a change cannot leave other fields inconsistent", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, monthlyOn31st);

    const response = await patch(item.id, { kind: "one_time" });

    expect(response.status).toBe(422);
    expect(Object.keys((await errorOf(response)).fieldErrors ?? {})).toEqual(
      expect.arrayContaining([
        "recurrenceMode",
        "intervalValue",
        "intervalUnit",
      ]),
    );
    expect(await storedItem(item.id)).toEqual(item);
  });

  it("can turn a recurring item one-time when the schedule is cleared with it", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, monthlyOn31st);

    const updated = await patched(item.id, {
      kind: "one_time",
      recurrenceMode: null,
      intervalValue: null,
      intervalUnit: null,
    });

    expect(updated).toMatchObject({ kind: "one_time", intervalValue: null });
  });

  it("makes a completed item recurring only after it is reopened", async () => {
    const owner = await signInAsNewUser();
    const created = await itemOf(owner, {
      title: "換護照",
      nextDueDate: "2026-04-20",
    });
    const { item } = await completeReminder(owner.id, created.id, {
      completedOn: TODAY,
      expectedDueDate: undefined,
    });
    const everyTenYears = {
      kind: "recurring",
      recurrenceMode: "fixed_due_date",
      intervalValue: 10,
      intervalUnit: "year",
    };

    const response = await patch(item.id, everyTenYears);

    expect(response.status).toBe(409);
    expect((await errorOf(response)).message).toContain("重新開啟");
    expect(await storedItem(item.id)).toEqual(item);

    await enableReminder(owner.id, item.id, "2036-04-20");
    expect(await patched(item.id, everyTenYears)).toMatchObject({
      kind: "recurring",
      lifecycle: "active",
      status: { status: "normal" },
      canComplete: true,
    });
  });

  it("still edits the other fields of a completed item, even when the form sends its kind", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, { title: "換護照", nextDueDate: TODAY });
    await completeReminder(owner.id, item.id, {
      completedOn: TODAY,
      expectedDueDate: undefined,
    });

    expect(
      await patched(item.id, { kind: "one_time", note: "新護照在抽屜" }),
    ).toMatchObject({
      note: "新護照在抽屜",
      status: { status: "completed" },
    });
  });

  it("does not change the lifecycle", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, { title: "x" });

    const response = await patch(item.id, { lifecycle: "completed" });

    expect(response.status).toBe(422);
    expect((await storedItem(item.id))?.lifecycle).toBe("active");
  });

  it("returns 400 for a body that is not JSON", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, { title: "x" });

    expect((await patch(item.id, "{")).status).toBe(400);
  });
});

describe("DELETE /api/reminders/[id]", () => {
  it("US-09-AC3 removes the item with its history and digest records", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, monthlyOn31st);
    await db.insert(maintenanceLogs).values({
      itemId: item.id,
      userId: owner.id,
      completedOn: "2026-04-30",
      dueBefore: "2026-04-30",
      dueAfter: "2026-05-31",
    });
    const [digest] = await db
      .insert(digests)
      .values({ userId: owner.id, digestDate: "2026-05-24" })
      .returning();
    await db.insert(digestNodes).values({
      digestId: digest!.id,
      itemId: item.id,
      dueDate: "2026-05-31",
      node: "lead",
    });

    const response = await remove(item.id);

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(await storedItem(item.id)).toBeUndefined();
    expect(await storedLogs(item.id)).toEqual([]);
    expect(
      await db
        .select()
        .from(digestNodes)
        .where(eq(digestNodes.itemId, item.id)),
    ).toEqual([]);
  });

  it("answers 404 the second time", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, { title: "x" });

    expect((await remove(item.id)).status).toBe(204);
    expect((await remove(item.id)).status).toBe(404);
  });
});
