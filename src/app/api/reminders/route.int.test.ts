import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { maintenanceItems } from "@/db/schema";
import {
  INTERVAL_MAX,
  INTERVAL_UNITS,
  LEAD_DAYS_OPTIONS,
} from "@/features/reminders/schemas";
import type {
  ListRemindersResponse,
  ReminderResponse,
} from "@/features/reminders/types";
import { addDays, evaluateNode } from "@/lib/date";
import {
  apiRequest,
  bodyOf,
  errorOf,
  routeContext,
} from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { freezeToday, TODAY } from "@/test/api/test-today";
import { storedItem } from "@/test/db/test-reminders";

import { PATCH } from "./[id]/route";
import { GET, POST } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

freezeToday();

beforeEach(() => {
  signOut();
});

const create = (body: unknown) =>
  POST(apiRequest("/api/reminders", { method: "POST", body }), undefined);

const list = (query = "") =>
  GET(apiRequest(`/api/reminders${query}`), undefined);

async function createItem(body: unknown) {
  const response = await create(body);
  expect(response.status).toBe(201);
  return (await bodyOf<ReminderResponse>(response)).item;
}

describe("POST /api/reminders", () => {
  it("US-04-AC1 saves an item with only a title, as needs setup", async () => {
    await signInAsNewUser();

    const item = await createItem({ title: "換護照" });

    expect(item).toMatchObject({
      title: "換護照",
      kind: "one_time",
      nextDueDate: null,
      lifecycle: "active",
      status: { status: "needs_setup" },
      canComplete: false,
    });
  });

  it("US-04-AC5 saves a recurring item without an interval, as needs setup and never in a digest", async () => {
    await signInAsNewUser();

    const item = await createItem({
      title: "換冷氣濾網",
      kind: "recurring",
      recurrenceMode: "completion_based",
      nextDueDate: TODAY,
    });

    expect(item.status).toEqual({ status: "needs_setup" });
    // Every day from well before to well after the due date: no digest node
    // (lead, due, overdue_1, overdue_8) ever fires for it.
    for (let offset = -400; offset <= 400; offset++) {
      expect(evaluateNode(item, addDays(TODAY, offset), 7)).toBeNull();
    }
  });

  it("US-04-AC2 accepts intervals within each unit's range and rejects the rest with a message", async () => {
    await signInAsNewUser();

    for (const unit of INTERVAL_UNITS) {
      const max = INTERVAL_MAX[unit];
      for (const intervalValue of [1, max]) {
        const item = await createItem({
          title: "週期",
          kind: "recurring",
          intervalValue,
          intervalUnit: unit,
        });
        expect([item.intervalValue, item.intervalUnit]).toEqual([
          intervalValue,
          unit,
        ]);
      }
      for (const intervalValue of [0, max + 1]) {
        const response = await create({
          title: "週期",
          kind: "recurring",
          intervalValue,
          intervalUnit: unit,
        });
        expect(response.status).toBe(422);
        const error = await errorOf(response);
        expect(error.fieldErrors?.intervalValue?.[0]).toContain(`1–${max}`);
      }
    }
  });

  it("US-04-AC4 offers the listed lead days, 1 week by default, kept per reminder", async () => {
    await signInAsNewUser();

    for (const leadDays of LEAD_DAYS_OPTIONS) {
      expect((await createItem({ title: "提前", leadDays })).leadDays).toBe(
        leadDays,
      );
    }
    const invalid = await create({ title: "提前", leadDays: 3 });
    expect(invalid.status).toBe(422);
    expect((await errorOf(invalid)).fieldErrors).toHaveProperty("leadDays");
    // Null used to mean "the user's default", which no longer exists.
    const missing = await create({ title: "提前", leadDays: null });
    expect(missing.status).toBe(422);
    expect((await errorOf(missing)).fieldErrors).toHaveProperty("leadDays");

    // Left out: 1 week, so due in 7 days is "due soon" and in 8 "normal".
    const inSeven = await createItem({
      title: "預設",
      nextDueDate: addDays(TODAY, 7),
    });
    const inEight = await createItem({
      title: "預設",
      nextDueDate: addDays(TODAY, 8),
    });
    expect(inSeven.leadDays).toBe(7);
    expect(inSeven.status).toEqual({ status: "due_soon", daysLeft: 7 });
    expect(inEight.status).toEqual({ status: "normal", daysLeft: 8 });

    // Changing one reminder leaves the others as they were.
    const edit = await PATCH(
      apiRequest(`/api/reminders/${inSeven.id}`, {
        method: "PATCH",
        body: { leadDays: 30 },
      }),
      routeContext({ id: inSeven.id }),
    );
    expect(edit.status).toBe(200);
    expect((await storedItem(inSeven.id))?.leadDays).toBe(30);
    expect((await storedItem(inEight.id))?.leadDays).toBe(7);
  });

  it("US-14-AC1 sets an insurance premium every N months or every N years", async () => {
    await signInAsNewUser();

    const halfYearly = await createItem({
      title: "汽車保險",
      kind: "recurring",
      intervalValue: 6,
      intervalUnit: "month",
      nextDueDate: "2026-07-15",
    });
    const everyTwoYears = await createItem({
      title: "長照險",
      kind: "recurring",
      intervalValue: 2,
      intervalUnit: "year",
      nextDueDate: "2027-01-31",
    });

    expect(halfYearly).toMatchObject({
      recurrenceMode: "fixed_due_date",
      intervalValue: 6,
      intervalUnit: "month",
    });
    expect(everyTwoYears).toMatchObject({
      intervalValue: 2,
      intervalUnit: "year",
    });
  });

  it("US-14-AC2 needs only a policy nickname and due date, and has no policy number field", async () => {
    await signInAsNewUser();

    const item = await createItem({ title: "壽險", nextDueDate: "2026-05-20" });
    expect(item.status).toEqual({ status: "normal", daysLeft: 40 });

    const response = await create({
      title: "壽險",
      nextDueDate: "2026-05-20",
      policyNumber: "A123456789",
    });
    expect(response.status).toBe(422);
    expect((await errorOf(response)).formErrors).toHaveLength(1);
  });

  it("sets the anchor day from the due date, and none without a date", async () => {
    await signInAsNewUser();

    const withDate = await createItem({
      title: "月底繳費",
      kind: "recurring",
      intervalValue: 1,
      intervalUnit: "month",
      nextDueDate: "2026-05-31",
    });
    const withoutDate = await createItem({ title: "還沒排" });

    expect(withDate.anchorDay).toBe(31);
    expect(withoutDate.anchorDay).toBeNull();
  });

  it("never returns the owner's user id", async () => {
    await signInAsNewUser();

    const item = await createItem({ title: "洗牙" });

    expect(item).not.toHaveProperty("userId");
  });

  it("returns 400 for a body that is not JSON", async () => {
    await signInAsNewUser();

    const response = await create("{title:");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("invalid_json");
  });

  it("returns 401 and creates nothing without a session", async () => {
    const owner = await signInAsNewUser();
    signOut();

    const response = await create({ title: "偷建" });

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
    const rows = await db
      .select()
      .from(maintenanceItems)
      .where(eq(maintenanceItems.userId, owner.id));
    expect(rows).toEqual([]);
  });
});

describe("GET /api/reminders", () => {
  it("lists only the signed-in user's items, undated first, then by due date", async () => {
    await signInAsNewUser();
    await createItem({ title: "其他人的", nextDueDate: TODAY });

    await signInAsNewUser();
    await createItem({ title: "五月", nextDueDate: "2026-05-01" });
    await createItem({ title: "待設定" });
    await createItem({ title: "四月", nextDueDate: "2026-04-20" });

    const response = await list();

    expect(response.status).toBe(200);
    const { items } = await bodyOf<ListRemindersResponse>(response);
    expect(items.map((item) => item.title)).toEqual(["待設定", "四月", "五月"]);
    expect(items[1]?.status).toEqual({ status: "normal", daysLeft: 10 });
  });

  it("filters by lifecycle", async () => {
    await signInAsNewUser();
    const active = await createItem({ title: "進行中" });
    const disabled = await createItem({ title: "停用" });
    await db
      .update(maintenanceItems)
      .set({ lifecycle: "disabled" })
      .where(eq(maintenanceItems.id, disabled.id));

    const activeOnly = await bodyOf<ListRemindersResponse>(
      await list("?lifecycle=active"),
    );
    const disabledOnly = await bodyOf<ListRemindersResponse>(
      await list("?lifecycle=disabled"),
    );

    expect(activeOnly.items.map((item) => item.id)).toEqual([active.id]);
    expect(disabledOnly.items.map((item) => item.id)).toEqual([disabled.id]);
    expect(disabledOnly.items[0]?.status).toEqual({ status: "disabled" });
  });

  it("returns 422 for an unknown lifecycle", async () => {
    await signInAsNewUser();

    const response = await list("?lifecycle=deleted");

    expect(response.status).toBe(422);
    expect((await errorOf(response)).fieldErrors).toHaveProperty("lifecycle");
  });

  it("returns 401 without a session", async () => {
    const response = await list();

    expect(response.status).toBe(401);
  });
});
