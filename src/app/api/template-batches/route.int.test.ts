import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  DELETE as deleteItem,
  PATCH as patchItem,
} from "@/app/api/reminders/[id]/route";
import { GET as listItems, POST as postItem } from "@/app/api/reminders/route";
import { db } from "@/db";
import { maintenanceItems, user } from "@/db/schema";
import type {
  ListRemindersResponse,
  ReminderDto,
  ReminderResponse,
} from "@/features/reminders/types";
import type { TemplateBatchResponse } from "@/features/templates/batch";
import { findTemplate, TEMPLATES } from "@/features/templates/templates";
import { templateToReminder } from "@/features/templates/to-reminder";
import { addDays } from "@/lib/date";
import {
  apiRequest,
  bodyOf,
  errorOf,
  routeContext,
} from "@/test/api/test-requests";
import { signInAs, signInAsNewUser, signOut } from "@/test/api/test-session";
import { freezeToday, NOW, TODAY } from "@/test/api/test-today";
import type { TestUser } from "@/test/db/test-users";

import { POST } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));
// The real function, which one test makes fail once.
vi.mock("@/features/templates/to-reminder", { spy: true });

freezeToday();

beforeEach(() => {
  signOut();
});

const send = (body: unknown) =>
  POST(
    apiRequest("/api/template-batches", { method: "POST", body }),
    undefined,
  );

const newId = () => crypto.randomUUID();

async function createBatch(templateIds: string[], batchId = newId()) {
  const response = await send({ batchId, templateIds });
  expect(response.status).toBe(201);
  return (await bodyOf<TemplateBatchResponse>(response)).items;
}

async function list() {
  const response = await listItems(apiRequest("/api/reminders"), undefined);
  return (await bodyOf<ListRemindersResponse>(response)).items;
}

const idsOf = (items: ReminderDto[]) => items.map(({ id }) => id);

const storedItems = (owner: TestUser) =>
  db
    .select()
    .from(maintenanceItems)
    .where(eq(maintenanceItems.userId, owner.id));

describe("POST /api/template-batches", () => {
  it("US-11-AC3 creates tax filing ready to go, and a passport that lacks only its date", async () => {
    await signInAsNewUser();

    const [tax, passport] = await createBatch(["income-tax", "passport"]);

    expect(tax).toMatchObject({
      kind: "recurring",
      recurrenceMode: "fixed_due_date",
      intervalValue: 1,
      intervalUnit: "year",
      nextDueDate: "2026-05-01",
      anchorDay: 1,
      leadDays: 0,
      status: { status: "normal", daysLeft: 21 },
    });
    expect(passport).toMatchObject({
      intervalValue: 10,
      intervalUnit: "year",
      nextDueDate: null,
      anchorDay: null,
      leadDays: 365,
      status: { status: "needs_setup" },
      // The interval is there, so entering a completion day is enough.
      canComplete: true,
    });
  });

  it("US-11-AC4 stores the basis, sources and verification date in the note", async () => {
    await signInAsNewUser();

    const items = await createBatch(TEMPLATES.map(({ id }) => id));

    items.forEach((item, index) => {
      const { basis, sources, verifiedAt } = TEMPLATES[index]!;
      expect(item.note).toContain(basis);
      for (const { name, url } of sources) {
        expect(item.note).toContain(`${name}\n${url}`);
      }
      expect(item.note).toContain(
        `查證日期：${verifiedAt.replaceAll("-", "/")}`,
      );
    });
  });

  it("US-12-AC3 creates another reminder from the same template in a later batch", async () => {
    const owner = await signInAsNewUser();

    const first = await createBatch(["scooter-maintenance"]);
    const second = await createBatch(["scooter-maintenance"]);

    expect(idsOf(first)).not.toEqual(idsOf(second));
    expect(await storedItems(owner)).toHaveLength(2);
  });

  it("US-12-AC4 makes the same reminder as typing it in, which can be edited and deleted", async () => {
    const owner = await signInAsNewUser();
    const [fromTemplate] = await createBatch(["income-tax"]);
    const typed = await postItem(
      apiRequest("/api/reminders", {
        method: "POST",
        body: templateToReminder(findTemplate("income-tax")!, TODAY),
      }),
      undefined,
    );
    const byHand = (await bodyOf<ReminderResponse>(typed)).item;

    // Every column, so nothing stored tells the two apart.
    const own = { id: "", createdAt: null, updatedAt: null };
    const [one, other] = await storedItems(owner);
    expect({ ...one, ...own }).toEqual({ ...other, ...own });

    const context = routeContext({ id: fromTemplate!.id });
    const edited = await patchItem(
      apiRequest("/api/reminders/x", {
        method: "PATCH",
        body: { title: "報稅", category: "其他", note: null, leadDays: 7 },
      }),
      context,
    );
    expect((await bodyOf<ReminderResponse>(edited)).item).toMatchObject({
      title: "報稅",
      category: "其他",
      note: null,
      leadDays: 7,
    });
    const deleted = await deleteItem(
      apiRequest("/api/reminders/x", { method: "DELETE" }),
      context,
    );
    expect(deleted.status).toBe(204);
    expect(idsOf(await list())).toEqual([byHand.id]);
  });

  it("US-24-AC5 keeps the template's lead days when the user's default changes", async () => {
    const owner = await signInAsNewUser({ leadDaysDefault: 7 });
    // 7 days, the same as the default, so falling back to it would show.
    const [rent] = await createBatch(["rent"]);
    await db
      .update(maintenanceItems)
      .set({
        intervalValue: 1,
        intervalUnit: "month",
        nextDueDate: addDays(TODAY, 10),
      })
      .where(eq(maintenanceItems.id, rent!.id));
    const [changed] = await db
      .update(user)
      .set({ leadDaysDefault: 30 })
      .where(eq(user.id, owner.id))
      .returning();
    signInAs(changed!);

    // Due in 10 days: "normal" under 7, "due soon" under 30.
    expect(await list()).toMatchObject([
      { leadDays: 7, status: { status: "normal", daysLeft: 10 } },
    ]);
  });

  it("answers and lists the reminders in the order they were checked", async () => {
    await signInAsNewUser();
    const templateIds = ["rent", "passport", "ac-filter", "credit-card"];

    const items = await createBatch(templateIds);

    const titles = templateIds.map((id) => findTemplate(id)!.title);
    expect(items.map(({ title }) => title)).toEqual(titles);
    expect((await list()).map(({ title }) => title)).toEqual(titles);
  });

  it("dates tax filing by the day in Taipei", async () => {
    await signInAsNewUser();
    const dueAt = async (instant: string) => {
      vi.setSystemTime(new Date(instant));
      return (await createBatch(["income-tax"]))[0]!.nextDueDate;
    };
    try {
      expect(await dueAt("2026-05-01T15:59:59Z")).toBe("2026-05-01");
      expect(await dueAt("2026-05-01T16:00:00Z")).toBe("2027-05-01");
    } finally {
      vi.setSystemTime(NOW);
    }
  });
});

describe("sending a batch again", () => {
  it("creates one batch from two simultaneous requests", async () => {
    const owner = await signInAsNewUser();
    const body = { batchId: newId(), templateIds: ["rent", "passport"] };

    const responses = await Promise.all([send(body), send(body)]);

    expect(responses.map(({ status }) => status).toSorted()).toEqual([
      200, 201,
    ]);
    const [first, second] = await Promise.all(
      responses.map((response) => bodyOf<TemplateBatchResponse>(response)),
    );
    expect(first).toEqual(second);
    expect(await storedItems(owner)).toHaveLength(2);
  });

  it("returns the first batch for the same selection in any order, without the deleted ones", async () => {
    const owner = await signInAsNewUser();
    const batchId = newId();
    const [rent, passport] = await createBatch(["rent", "passport"], batchId);

    const again = await send({ batchId, templateIds: ["passport", "rent"] });
    expect(again.status).toBe(200);
    expect(await bodyOf(again)).toEqual({ items: [rent, passport] });

    await db.delete(maintenanceItems).where(eq(maintenanceItems.id, rent!.id));
    const later = await send({ batchId, templateIds: ["rent", "passport"] });
    expect(await bodyOf(later)).toEqual({ items: [passport] });
    expect(await storedItems(owner)).toHaveLength(1);
  });

  it("refuses a different selection with a 409 and creates nothing", async () => {
    const owner = await signInAsNewUser();
    const batchId = newId();
    await createBatch(["rent"], batchId);

    const response = await send({ batchId, templateIds: ["rent", "passport"] });

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("conflict");
    expect(await storedItems(owner)).toHaveLength(1);
  });

  it("treats another user's key as new, and shows them nothing of that batch", async () => {
    const batchId = newId();
    await signInAsNewUser();
    const theirs = await createBatch(["rent"], batchId);

    const other = await signInAsNewUser();
    const mine = await createBatch(["rent"], batchId);

    expect(idsOf(mine)).not.toEqual(idsOf(theirs));
    expect((await storedItems(other)).map(({ id }) => id)).toEqual(idsOf(mine));
  });
});

describe("a batch that is not valid", () => {
  it("is a 401 without a session", async () => {
    const response = await send({ batchId: newId(), templateIds: ["rent"] });
    expect(response.status).toBe(401);
  });

  it.each([
    ["no templates", { templateIds: [] }, "templateIds"],
    ["an unknown template", { templateIds: ["rent", "boat"] }, "templateIds"],
    ["a template twice", { templateIds: ["rent", "rent"] }, "templateIds"],
    ["a key that is not a UUID", { batchId: "1" }, "batchId"],
  ])("is a 422 with %s", async (_, change, field) => {
    const owner = await signInAsNewUser();

    const response = await send({
      batchId: newId(),
      templateIds: ["rent"],
      ...change,
    });

    expect(response.status).toBe(422);
    expect((await errorOf(response)).fieldErrors).toHaveProperty(field);
    expect(await storedItems(owner)).toHaveLength(0);
  });

  it("is a 422 when it carries the answers to the questions", async () => {
    await signInAsNewUser();
    const response = await send({
      batchId: newId(),
      templateIds: ["rent"],
      answers: { renting: true },
    });
    expect(response.status).toBe(422);
    expect((await errorOf(response)).formErrors).toHaveLength(1);
  });
});

it("keeps nothing of a batch that fails halfway, so it can be sent again", async () => {
  const owner = await signInAsNewUser();
  const body = { batchId: newId(), templateIds: ["passport", "rent"] };
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  // The batch row is written first; then a check constraint refuses this.
  vi.mocked(templateToReminder).mockReturnValueOnce({
    ...templateToReminder(findTemplate("passport")!, TODAY),
    leadDays: -1 as 0,
  });

  expect((await send(body)).status).toBe(500);
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
  expect(await storedItems(owner)).toHaveLength(0);

  expect((await send(body)).status).toBe(201);
  expect(await storedItems(owner)).toHaveLength(2);
});
