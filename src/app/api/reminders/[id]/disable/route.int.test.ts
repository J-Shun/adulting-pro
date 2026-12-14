import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CreateReminderInput } from "@/features/reminders/schemas";
import { completeReminder } from "@/features/reminders/server/completion";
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

import { POST } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

freezeToday();

beforeEach(() => {
  signOut();
});

const disable = (id: string) =>
  POST(
    apiRequest(`/api/reminders/${id}/disable`, { method: "POST" }),
    routeContext({ id }),
  );

const completeToday = { completedOn: TODAY, expectedDueDate: undefined };

const rent: CreateReminderInput = {
  title: "繳房租",
  kind: "recurring",
  intervalValue: 1,
  intervalUnit: "month",
  nextDueDate: "2026-03-10",
};

describe("POST /api/reminders/[id]/disable", () => {
  it("US-09-AC1 a disabled item is never in a digest, and its history is kept", async () => {
    const owner = await signInAsNewUser();
    const created = await itemOf(owner, rent);
    const { item: before, log } = await completeReminder(
      owner.id,
      created.id,
      completeToday,
    );
    const digestDays = (item: Parameters<typeof evaluateNode>[0]) =>
      Array.from({ length: 61 }, (_, i) => addDays(TODAY, i - 30)).filter(
        (day) => evaluateNode(item, day, 7) !== null,
      );
    expect(digestDays(before)).toHaveLength(4);

    const response = await disable(created.id);

    expect(response.status).toBe(200);
    const { item } = await bodyOf<ReminderResponse>(response);
    expect(item.status).toEqual({ status: "disabled" });
    expect(digestDays(item)).toEqual([]);
    expect(await storedLogs(created.id)).toEqual([log]);
    // Only the lifecycle changed.
    expect(await storedItem(created.id)).toEqual({
      ...before,
      lifecycle: "disabled",
      updatedAt: expect.any(Date),
    });
  });

  it("changes nothing the second time", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);
    await disable(item.id);
    const disabled = await storedItem(item.id);

    expect((await disable(item.id)).status).toBe(200);

    expect(await storedItem(item.id)).toEqual(disabled);
  });

  it("refuses a completed item", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, { title: "換護照", nextDueDate: TODAY });
    await completeReminder(owner.id, item.id, completeToday);

    const response = await disable(item.id);

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("conflict");
    expect((await storedItem(item.id))?.lifecycle).toBe("completed");
  });

  it("answers 404 for someone else's item and 401 without a session", async () => {
    const owner = await signInAsNewUser();
    const item = await itemOf(owner, rent);

    await signInAsNewUser();
    expect((await disable(item.id)).status).toBe(404);
    signOut();
    expect((await disable(item.id)).status).toBe(401);

    expect(await storedItem(item.id)).toEqual(item);
  });
});
