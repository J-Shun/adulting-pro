// The digest job against a real database. The job looks at every user, and
// other test files share the database, so each test creates its own users
// and only checks what was written for them.
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { maintenanceItems } from "@/db/schema";
import { addDays } from "@/lib/date";
import { storedDigests } from "@/test/db/test-digests";
import { itemOf } from "@/test/db/test-reminders";
import { createTestUser } from "@/test/db/test-users";

import { recordDigests } from "./run";

const DAY = "2027-03-01";

describe("recordDigests", () => {
  it("writes one pending digest with the nodes each item hits today", async () => {
    const owner = await createTestUser();
    const due = await itemOf(owner, { title: "繳房租", nextDueDate: DAY });
    const lead = await itemOf(owner, {
      title: "換護照",
      nextDueDate: addDays(DAY, 7),
    });
    const overdue = await itemOf(owner, {
      title: "繳保費",
      nextDueDate: addDays(DAY, -8),
    });
    await itemOf(owner, { title: "還不用提醒", nextDueDate: addDays(DAY, 5) });

    await recordDigests(DAY);

    const [digest, ...others] = await storedDigests(owner.id);
    expect(others).toEqual([]);
    expect(digest).toMatchObject({
      digestDate: DAY,
      status: "pending",
      attempts: 0,
    });
    expect(digest!.nodes).toEqual(
      expect.arrayContaining([
        { itemId: due.id, dueDate: DAY, node: "due" },
        { itemId: lead.id, dueDate: addDays(DAY, 7), node: "lead" },
        { itemId: overdue.id, dueDate: addDays(DAY, -8), node: "overdue_8" },
      ]),
    );
    expect(digest!.nodes).toHaveLength(3);
  });

  it("writes nothing for a user with no node today, even with items in the 3-day preview", async () => {
    const owner = await createTestUser();
    await itemOf(owner, { title: "後天到期", nextDueDate: addDays(DAY, 2) });

    await recordDigests(DAY);

    expect(await storedDigests(owner.id)).toEqual([]);
  });

  it("records nothing new when run again the same day", async () => {
    const owner = await createTestUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: DAY });

    await recordDigests(DAY);
    const first = await storedDigests(owner.id);
    await recordDigests(DAY);

    expect(await storedDigests(owner.id)).toEqual(first);
  });

  it("never adds to a digest that already exists, so its content is fixed", async () => {
    const owner = await createTestUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: DAY });
    await recordDigests(DAY);

    await itemOf(owner, { title: "後來才建立", nextDueDate: DAY });
    await recordDigests(DAY);

    const [digest] = await storedDigests(owner.id);
    expect(digest!.nodes).toHaveLength(1);
  });

  it("skips users who paused all email or whose account is being deleted", async () => {
    const paused = await createTestUser({ emailPaused: true });
    const deleting = await createTestUser({ status: "deleting" });
    await itemOf(paused, { title: "繳房租", nextDueDate: DAY });
    await itemOf(deleting, { title: "繳房租", nextDueDate: DAY });

    await recordDigests(DAY);

    expect(await storedDigests(paused.id)).toEqual([]);
    expect(await storedDigests(deleting.id)).toEqual([]);
  });

  it("skips email-off, disabled, completed and needs-setup items", async () => {
    const owner = await createTestUser();
    await itemOf(owner, {
      title: "關閉通知",
      nextDueDate: DAY,
      emailEnabled: false,
    });
    const disabled = await itemOf(owner, { title: "停用", nextDueDate: DAY });
    const completed = await itemOf(owner, { title: "完成", nextDueDate: DAY });
    await db
      .update(maintenanceItems)
      .set({ lifecycle: "disabled" })
      .where(eq(maintenanceItems.id, disabled.id));
    await db
      .update(maintenanceItems)
      .set({ lifecycle: "completed" })
      .where(eq(maintenanceItems.id, completed.id));
    await itemOf(owner, {
      title: "沒有週期",
      kind: "recurring",
      nextDueDate: DAY,
    });

    await recordDigests(DAY);

    expect(await storedDigests(owner.id)).toEqual([]);
  });

  it("uses the user's default lead days for items without their own", async () => {
    const owner = await createTestUser({ leadDaysDefault: 14 });
    const item = await itemOf(owner, {
      title: "換護照",
      nextDueDate: addDays(DAY, 14),
    });

    await recordDigests(DAY);

    const [digest] = await storedDigests(owner.id);
    expect(digest!.nodes).toEqual([
      { itemId: item.id, dueDate: addDays(DAY, 14), node: "lead" },
    ]);
  });
});
