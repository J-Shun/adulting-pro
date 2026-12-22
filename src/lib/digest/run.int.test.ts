// The digest job against a real database. The job looks at every user, and
// other test files share the database, so each test creates its own users
// and only checks what was written for them.
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { digests, lineLinks, maintenanceItems, user } from "@/db/schema";
import { addDays, computeStatus } from "@/lib/date";
import { hasFailedDigest } from "@/features/account/server/digest-alert";
import { fakeClock, fakeSender, fakeSleep } from "@/test/digest/fake-sender";
import { digestOf, storedDigests } from "@/test/db/test-digests";
import { itemOf } from "@/test/db/test-reminders";
import {
  createLinkedUser,
  lineLinkOf,
  type LinkedTestUser,
} from "@/test/db/test-line-links";
import { createTestUser } from "@/test/db/test-users";

import { digestFlexMessage } from "./flex";
import {
  MAX_SEND_ATTEMPTS,
  OUT_OF_TIME,
  RETRY_DELAYS_MS,
  SEND_CONCURRENCY,
  SEND_RESERVE_MS,
  recordDigests,
  runDigest,
  runDigestRetry,
  sendPendingDigests,
} from "./run";
import { DigestSendError, notConfiguredSender } from "./sender";

const DAY = "2027-03-01";

/** 08:05 in Taipei on `day`: when the 00:00 UTC cron has just started. */
const morningOf = (day: string) => new Date(`${day}T00:05:00Z`);

/** 10:00 in Taipei on `day`. */
const tenOClockOf = (day: string) => new Date(`${day}T02:00:00Z`);

/** 11:05 in Taipei on `day`: when the 03:00 UTC retry cron has just started. */
const retryTimeOf = (day: string) => new Date(`${day}T03:05:00Z`);

describe("recordDigests", () => {
  it("writes one pending digest with the nodes each item hits today", async () => {
    const owner = await createLinkedUser();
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
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "後天到期", nextDueDate: addDays(DAY, 2) });

    await recordDigests(DAY);

    expect(await storedDigests(owner.id)).toEqual([]);
  });

  it("records nothing new when run again the same day", async () => {
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: DAY });

    await recordDigests(DAY);
    const first = await storedDigests(owner.id);
    await recordDigests(DAY);

    expect(await storedDigests(owner.id)).toEqual(first);
  });

  it("never adds to a digest that already exists, so its content is fixed", async () => {
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: DAY });
    await recordDigests(DAY);

    await itemOf(owner, { title: "後來才建立", nextDueDate: DAY });
    await recordDigests(DAY);

    const [digest] = await storedDigests(owner.id);
    expect(digest!.nodes).toHaveLength(1);
  });

  it("keeps no digest when every node today was already sent for the same due date", async () => {
    const owner = await createLinkedUser();
    const passport = await itemOf(owner, {
      title: "換護照",
      nextDueDate: addDays(DAY, 14),
      leadDays: 14,
    });
    await recordDigests(DAY);

    // d = N again a week later, for the same due date.
    await db
      .update(maintenanceItems)
      .set({ leadDays: 7 })
      .where(eq(maintenanceItems.id, passport.id));
    await recordDigests(addDays(DAY, 7));

    expect(
      (await storedDigests(owner.id)).map((digest) => digest.digestDate),
    ).toEqual([DAY]);
  });

  it("skips users who paused the daily digest or whose account is being deleted", async () => {
    const paused = await createLinkedUser({ digestPaused: true });
    const deleting = await createLinkedUser({ status: "deleting" });
    await itemOf(paused, { title: "繳房租", nextDueDate: DAY });
    await itemOf(deleting, { title: "繳房租", nextDueDate: DAY });

    await recordDigests(DAY);

    expect(await storedDigests(paused.id)).toEqual([]);
    expect(await storedDigests(deleting.id)).toEqual([]);
  });

  it("skips users who have not linked LINE or do not follow the Official Account", async () => {
    const unlinked = await createTestUser();
    const blocking = await createTestUser();
    await lineLinkOf(blocking, { isFriend: false });
    await itemOf(unlinked, { title: "繳房租", nextDueDate: DAY });
    await itemOf(blocking, { title: "繳房租", nextDueDate: DAY });

    await recordDigests(DAY);

    expect(await storedDigests(unlinked.id)).toEqual([]);
    expect(await storedDigests(blocking.id)).toEqual([]);
  });

  it("skips digest-off, disabled, completed and needs-setup items", async () => {
    const owner = await createLinkedUser();
    await itemOf(owner, {
      title: "關閉通知",
      nextDueDate: DAY,
      digestEnabled: false,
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

  it("uses each item's own lead days", async () => {
    const owner = await createLinkedUser();
    const item = await itemOf(owner, {
      title: "換護照",
      nextDueDate: addDays(DAY, 14),
      leadDays: 14,
    });
    await itemOf(owner, {
      title: "繳房租",
      nextDueDate: addDays(DAY, 14),
    });

    await recordDigests(DAY);

    const [digest] = await storedDigests(owner.id);
    expect(digest!.nodes).toEqual([
      { itemId: item.id, dueDate: addDays(DAY, 14), node: "lead" },
    ]);
  });
});

describe("runDigest", () => {
  const DAY2 = "2027-06-01";

  async function setStoredLeadDays(itemId: string, leadDays: number) {
    await db
      .update(maintenanceItems)
      .set({ leadDays })
      .where(eq(maintenanceItems.id, itemId));
  }

  it("sends one digest to the linked LINE account, with today's items and the 3-day preview", async () => {
    const { sender, sentTo } = fakeSender();
    const owner = await createLinkedUser();
    const rent = await itemOf(owner, { title: "繳房租", nextDueDate: DAY2 });
    const filter = await itemOf(owner, {
      title: "換濾網",
      nextDueDate: addDays(DAY2, 2),
    });

    const result = await runDigest({ now: morningOf(DAY2), sender });

    expect(result.date).toBe(DAY2);
    const [sent, ...more] = sentTo(owner.lineUserId);
    expect(more).toEqual([]);
    const [digest] = await storedDigests(owner.id);
    expect(sent).toEqual({
      retryKey: digest!.retryKey,
      message: {
        to: owner.lineUserId,
        digestDate: DAY2,
        today: [
          {
            itemId: rent.id,
            title: "繳房租",
            dueDate: DAY2,
            status: { status: "due_soon", daysLeft: 0 },
            node: "due",
          },
        ],
        upcoming: [
          {
            itemId: filter.id,
            title: "換濾網",
            dueDate: addDays(DAY2, 2),
            status: { status: "due_soon", daysLeft: 2 },
          },
        ],
      },
    });
    expect(digest).toMatchObject({
      status: "accepted",
      attempts: 1,
      providerMessageId: expect.stringMatching(/^fake-/),
      lastError: null,
    });
  });

  it("keeps a digest pending when sending fails, and the next run sends the same digest with the same key", async () => {
    const { sender, sentTo, failFor, recover } = fakeSender();
    const { sleep } = fakeSleep();
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: DAY2 });

    failFor(owner.lineUserId);
    const first = await runDigest({ now: morningOf(DAY2), sender, sleep });
    expect(first.failed).toBeGreaterThanOrEqual(1);
    const [failed] = await storedDigests(owner.id);
    expect(failed).toMatchObject({
      status: "pending",
      attempts: MAX_SEND_ATTEMPTS,
      lastError: "fake provider rejected the message",
    });

    recover(owner.lineUserId);
    await runDigest({ now: tenOClockOf(DAY2), sender, sleep });

    const [sent, ...more] = sentTo(owner.lineUserId);
    expect(more).toEqual([]);
    expect(sent!.retryKey).toBe(failed!.retryKey);
    expect(sent!.message.today).toHaveLength(1);
    const [digest] = await storedDigests(owner.id);
    expect(digest).toMatchObject({
      status: "accepted",
      attempts: MAX_SEND_ATTEMPTS + 1,
      lastError: null,
    });
  });

  describe("retries within one run", () => {
    const DAY4 = "2027-10-01";

    it("tries again after a short wait, with the same key, until LINE accepts", async () => {
      const { sender, sentTo, attemptsTo, failFor } = fakeSender();
      const { sleep, waits } = fakeSleep();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY4 });
      await recordDigests(DAY4);

      failFor(owner.lineUserId, { times: 2 });
      await sendPendingDigests(DAY4, sender, { sleep });

      expect(sentTo(owner.lineUserId)).toHaveLength(1);
      const [digest] = await storedDigests(owner.id);
      expect(
        new Set(attemptsTo(owner.lineUserId).map((a) => a.retryKey)),
      ).toEqual(new Set([digest!.retryKey]));
      expect(waits).toEqual(expect.arrayContaining([...RETRY_DELAYS_MS]));
      expect(digest).toMatchObject({
        status: "accepted",
        attempts: 3,
        lastError: null,
      });
    });

    it("stops after 3 attempts and leaves the digest pending", async () => {
      const { sender, attemptsTo, failFor } = fakeSender();
      const { sleep } = fakeSleep();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY4 });
      await recordDigests(DAY4);

      failFor(owner.lineUserId);
      await sendPendingDigests(DAY4, sender, { sleep });

      expect(attemptsTo(owner.lineUserId)).toHaveLength(MAX_SEND_ATTEMPTS);
      const [digest] = await storedDigests(owner.id);
      expect(digest).toMatchObject({
        status: "pending",
        attempts: MAX_SEND_ATTEMPTS,
      });
    });

    it("does not retry a failure that retrying cannot fix", async () => {
      const { sender, attemptsTo, failFor } = fakeSender();
      const { sleep } = fakeSleep();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY4 });
      await recordDigests(DAY4);

      failFor(owner.lineUserId, { retryable: false });
      await sendPendingDigests(DAY4, sender, { sleep });

      expect(attemptsTo(owner.lineUserId)).toHaveLength(1);
      const [digest] = await storedDigests(owner.id);
      expect(digest).toMatchObject({ status: "pending", attempts: 1 });
    });

    it("treats an error that is not an answer from LINE, such as a network failure, as worth retrying", async () => {
      const { sleep } = fakeSleep();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY4 });
      await recordDigests(DAY4);
      let calls = 0;

      await sendPendingDigests(
        DAY4,
        {
          async send(message) {
            if (message.to !== owner.lineUserId)
              return { providerMessageId: null };
            calls += 1;
            if (calls === 1) throw new TypeError("fetch failed");
            return { providerMessageId: "after-network-error" };
          },
        },
        { sleep },
      );

      const [digest] = await storedDigests(owner.id);
      expect(digest).toMatchObject({
        status: "accepted",
        attempts: 2,
        providerMessageId: "after-network-error",
      });
    });
  });

  it("US-03-AC3 sends to no account that is being deleted, not even a digest recorded before", async () => {
    const { sender, sentTo, failFor, recover } = fakeSender();
    const alreadyDeleting = await createLinkedUser({ status: "deleting" });
    await itemOf(alreadyDeleting, { title: "繳房租", nextDueDate: DAY2 });
    // Recorded, not sent yet, when the deletion starts.
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: DAY2 });
    failFor(owner.lineUserId, { retryable: false });
    await runDigest({ now: morningOf(DAY2), sender });
    recover(owner.lineUserId);

    await db
      .update(user)
      .set({ status: "deleting" })
      .where(eq(user.id, owner.id));
    await runDigest({ now: tenOClockOf(DAY2), sender });

    expect(sentTo(alreadyDeleting.lineUserId)).toEqual([]);
    expect(sentTo(owner.lineUserId)).toEqual([]);
    const [digest] = await storedDigests(owner.id);
    expect(digest!.status).toBe("pending");
  });

  describe("items dealt with between recording and sending", () => {
    const DAY3 = "2027-09-01";

    async function updateItem(
      itemId: string,
      values: Partial<typeof maintenanceItems.$inferInsert>,
    ) {
      await db
        .update(maintenanceItems)
        .set(values)
        .where(eq(maintenanceItems.id, itemId));
    }

    it("leaves out items completed, rescheduled, disabled or taken off the digest since recording", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "還沒處理", nextDueDate: DAY3 });
      const completed = await itemOf(owner, {
        title: "完成了（單次）",
        nextDueDate: DAY3,
      });
      const renewed = await itemOf(owner, {
        title: "完成了（週期）",
        kind: "recurring",
        intervalValue: 1,
        intervalUnit: "month",
        nextDueDate: DAY3,
      });
      const moved = await itemOf(owner, {
        title: "改了日期",
        nextDueDate: DAY3,
      });
      const disabled = await itemOf(owner, {
        title: "停用",
        nextDueDate: DAY3,
      });
      const quiet = await itemOf(owner, {
        title: "關閉通知",
        nextDueDate: DAY3,
      });
      const removed = await itemOf(owner, { title: "刪除", nextDueDate: DAY3 });
      await recordDigests(DAY3);

      await updateItem(completed.id, { lifecycle: "completed" });
      await updateItem(renewed.id, { nextDueDate: addDays(DAY3, 30) });
      await updateItem(moved.id, { nextDueDate: addDays(DAY3, 10) });
      await updateItem(disabled.id, { lifecycle: "disabled" });
      await updateItem(quiet.id, { digestEnabled: false });
      await db
        .delete(maintenanceItems)
        .where(eq(maintenanceItems.id, removed.id));
      await sendPendingDigests(DAY3, sender);

      const [sent] = sentTo(owner.lineUserId);
      expect(sent!.message.today.map((item) => item.title)).toEqual([
        "還沒處理",
      ]);
      // The left-out nodes stay recorded, so they are never sent later.
      const [digest] = await storedDigests(owner.id);
      expect(digest).toMatchObject({ status: "accepted" });
      expect(digest!.nodes).toHaveLength(6);
    });

    it("lists an item again when its completion was undone before sending", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      const rent = await itemOf(owner, {
        title: "繳房租",
        kind: "recurring",
        intervalValue: 1,
        intervalUnit: "month",
        nextDueDate: DAY3,
      });
      await recordDigests(DAY3);

      await updateItem(rent.id, { nextDueDate: addDays(DAY3, 30) });
      await updateItem(rent.id, { nextDueDate: DAY3 });
      await sendPendingDigests(DAY3, sender);

      expect(
        sentTo(owner.lineUserId)[0]!.message.today.map((item) => item.title),
      ).toEqual(["繳房租"]);
    });

    it("sends nothing and marks the digest skipped when every item was dealt with, keeping its nodes", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      const rent = await itemOf(owner, { title: "繳房租", nextDueDate: DAY3 });
      await itemOf(owner, { title: "後天到期", nextDueDate: addDays(DAY3, 2) });
      await recordDigests(DAY3);

      await updateItem(rent.id, { lifecycle: "completed" });
      const result = await sendPendingDigests(DAY3, sender);

      expect(result.skipped).toBeGreaterThanOrEqual(1);
      expect(sentTo(owner.lineUserId)).toEqual([]);
      const [digest] = await storedDigests(owner.id);
      expect(digest).toMatchObject({ status: "skipped", attempts: 0 });
      expect(digest!.nodes).toEqual([
        { itemId: rent.id, dueDate: DAY3, node: "due" },
      ]);

      // A skipped digest is final: not sent even if the item is reopened.
      await updateItem(rent.id, { lifecycle: "active" });
      await runDigest({ now: tenOClockOf(DAY3), sender });
      expect(sentTo(owner.lineUserId)).toEqual([]);
    });

    it("marks the digest skipped when the user paused the daily digest after it was recorded", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY3 });
      await recordDigests(DAY3);

      await db
        .update(user)
        .set({ digestPaused: true })
        .where(eq(user.id, owner.id));
      await sendPendingDigests(DAY3, sender);

      expect(sentTo(owner.lineUserId)).toEqual([]);
      const [digest] = await storedDigests(owner.id);
      expect(digest!.status).toBe("skipped");
    });

    it("US-27-AC6 marks the digest skipped, and sends nothing, when the user unlinked LINE or blocked the account after it was recorded", async () => {
      const { sender, attemptsTo } = fakeSender();
      const unlinked = await createLinkedUser();
      const blocking = await createLinkedUser();
      await itemOf(unlinked, { title: "繳房租", nextDueDate: DAY3 });
      await itemOf(blocking, { title: "繳房租", nextDueDate: DAY3 });
      await recordDigests(DAY3);

      await db.delete(lineLinks).where(eq(lineLinks.userId, unlinked.id));
      await db
        .update(lineLinks)
        .set({ isFriend: false })
        .where(eq(lineLinks.userId, blocking.id));
      await sendPendingDigests(DAY3, sender);

      for (const owner of [unlinked, blocking]) {
        expect(attemptsTo(owner.lineUserId)).toEqual([]);
        const [digest, ...others] = await storedDigests(owner.id);
        expect(others).toEqual([]);
        expect(digest).toMatchObject({ status: "skipped", attempts: 0 });
      }
    });
  });

  describe("US-15 daily digest", () => {
    it("US-15-AC2 sends nothing on a day when no item hits a node", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "後天到期", nextDueDate: addDays(DAY2, 2) });
      await itemOf(owner, { title: "下個月", nextDueDate: addDays(DAY2, 30) });

      await runDigest({ now: morningOf(DAY2), sender });

      expect(sentTo(owner.lineUserId)).toEqual([]);
      expect(await storedDigests(owner.id)).toEqual([]);
    });

    it("US-15-AC4 an item due today but created after the morning run is not sent today, and is listed as overdue day 1 tomorrow", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY2 });
      await runDigest({ now: morningOf(DAY2), sender });

      const late = await itemOf(owner, {
        title: "10 點才建立",
        nextDueDate: DAY2,
      });
      // Even a rerun the same day leaves today's digest as it was.
      await runDigest({ now: tenOClockOf(DAY2), sender });
      await runDigest({ now: morningOf(addDays(DAY2, 1)), sender });

      const sent = sentTo(owner.lineUserId).map(({ message }) => ({
        day: message.digestDate,
        items: message.today.map(({ title, node }) => ({ title, node })),
      }));
      expect(sent).toEqual([
        { day: DAY2, items: [{ title: "繳房租", node: "due" }] },
        {
          day: addDays(DAY2, 1),
          items: [
            { title: "10 點才建立", node: "overdue_1" },
            { title: "繳房租", node: "overdue_1" },
          ],
        },
      ]);
      const nodesOfLate = (await storedDigests(owner.id)).flatMap((digest) =>
        digest.nodes.filter((node) => node.itemId === late.id),
      );
      expect(nodesOfLate).toEqual([
        { itemId: late.id, dueDate: DAY2, node: "overdue_1" },
      ]);
    });

    it("US-15-AC6 the message contains no reminder notes", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      await itemOf(owner, {
        title: "繳房租",
        nextDueDate: DAY2,
        note: "提醒備註：轉帳帳號 012-3456",
      });
      await itemOf(owner, {
        title: "換濾網",
        nextDueDate: addDays(DAY2, 2),
        note: "提醒備註：型號 F-123",
      });

      await runDigest({ now: morningOf(DAY2), sender });

      const [sent] = sentTo(owner.lineUserId);
      const pushed = JSON.stringify(
        digestFlexMessage(sent!.message, "https://adulting.example.test"),
      );
      expect(pushed).toContain("繳房租");
      expect(pushed).toContain("換濾網");
      for (const secret of ["轉帳帳號", "型號 F-123"]) {
        expect(pushed).not.toContain(secret);
      }
    });
  });

  describe("US-16 no duplicates", () => {
    it("US-16-AC1 running twice the same day sends one message", async () => {
      const { sender, sentTo, attemptsTo } = fakeSender();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY2 });

      await runDigest({ now: morningOf(DAY2), sender });
      await runDigest({ now: morningOf(DAY2), sender });

      expect(sentTo(owner.lineUserId)).toHaveLength(1);
      // The second run did not even try: the digest was already accepted.
      expect(attemptsTo(owner.lineUserId)).toHaveLength(1);
      expect(await storedDigests(owner.id)).toHaveLength(1);
    });

    it("US-16-AC2 the same node of the same item is never in two messages", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      const passport = await itemOf(owner, {
        title: "換護照",
        nextDueDate: addDays(DAY2, 14),
        leadDays: 14,
      });
      await itemOf(owner, { title: "繳房租", nextDueDate: addDays(DAY2, 7) });

      await runDigest({ now: morningOf(DAY2), sender });
      // A week later the user shortens the notice to 1 week: d = N again,
      // so the lead node is hit a second time for the same due date.
      await setStoredLeadDays(passport.id, 7);
      await runDigest({ now: morningOf(addDays(DAY2, 7)), sender });

      const leads = sentTo(owner.lineUserId).flatMap(({ message }) =>
        message.today.filter(
          (item) => item.itemId === passport.id && item.node === "lead",
        ),
      );
      expect(leads).toHaveLength(1);
      // The rent's due node still went out on the second day.
      expect(sentTo(owner.lineUserId)).toHaveLength(2);
    });
  });

  describe("US-17 control the digest", () => {
    it("US-17-AC1 sends nothing to a user who paused the daily digest", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser({ digestPaused: true });
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY2 });

      await runDigest({ now: morningOf(DAY2), sender });

      expect(sentTo(owner.lineUserId)).toEqual([]);
    });

    it("US-17-AC2 a digest-off item is in neither today's section nor the preview, and its status still shows", async () => {
      const { sender, sentTo } = fakeSender();
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: DAY2 });
      const quietToday = await itemOf(owner, {
        title: "不列入：今天",
        nextDueDate: DAY2,
        digestEnabled: false,
      });
      await itemOf(owner, {
        title: "不列入：後天",
        nextDueDate: addDays(DAY2, 2),
        digestEnabled: false,
      });

      await runDigest({ now: morningOf(DAY2), sender });

      const [sent] = sentTo(owner.lineUserId);
      expect(sent!.message.today.map((item) => item.title)).toEqual(["繳房租"]);
      expect(sent!.message.upcoming).toEqual([]);
      expect(computeStatus(quietToday, DAY2)).toEqual({
        status: "due_soon",
        daysLeft: 0,
      });
    });
  });
});

describe("runDigestRetry", () => {
  // Each test has its own day: a run sends for every user with a pending
  // digest that day, and a test may leave one pending on purpose.

  it("sends a digest still pending since the morning, with the same key", async () => {
    const day = "2028-01-03";
    const { sender, sentTo, failFor, recover } = fakeSender();
    const { sleep } = fakeSleep();
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: day });
    failFor(owner.lineUserId);
    await runDigest({ now: morningOf(day), sender, sleep });
    recover(owner.lineUserId);

    const result = await runDigestRetry({
      now: retryTimeOf(day),
      sender,
      sleep,
    });

    expect(result.date).toBe(day);
    const [sent, ...more] = sentTo(owner.lineUserId);
    expect(more).toEqual([]);
    const [digest] = await storedDigests(owner.id);
    expect(sent!.retryKey).toBe(digest!.retryKey);
    expect(digest).toMatchObject({
      status: "accepted",
      attempts: MAX_SEND_ATTEMPTS + 1,
      lastError: null,
    });
  });

  it("marks failed a digest it still cannot send after 3 attempts, and never tries it again", async () => {
    const day = "2028-01-04";
    const { sender, attemptsTo, failFor } = fakeSender();
    const { sleep } = fakeSleep();
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: day });
    failFor(owner.lineUserId);
    await runDigest({ now: morningOf(day), sender, sleep });

    const result = await runDigestRetry({
      now: retryTimeOf(day),
      sender,
      sleep,
    });

    expect(result.failed).toBeGreaterThanOrEqual(1);
    expect(attemptsTo(owner.lineUserId)).toHaveLength(2 * MAX_SEND_ATTEMPTS);
    const [digest] = await storedDigests(owner.id);
    expect(digest).toMatchObject({
      status: "failed",
      attempts: 2 * MAX_SEND_ATTEMPTS,
      lastError: "fake provider rejected the message",
    });

    // Neither job sends a failed digest again, the same day or the next.
    await runDigestRetry({ now: retryTimeOf(day), sender, sleep });
    await runDigest({ now: morningOf(day), sender, sleep });
    await runDigest({ now: morningOf(addDays(day, 1)), sender, sleep });
    // The next day has a digest of its own (overdue day 1), with its own key.
    const key = digest!.retryKey;
    expect(
      attemptsTo(owner.lineUserId).filter((a) => a.retryKey === key),
    ).toHaveLength(2 * MAX_SEND_ATTEMPTS);
  });

  it("tries once and marks failed when retrying cannot help", async () => {
    const day = "2028-01-05";
    const { sender, attemptsTo, failFor } = fakeSender();
    const { sleep } = fakeSleep();
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: day });
    await recordDigests(day);
    failFor(owner.lineUserId, { retryable: false });

    await runDigestRetry({ now: retryTimeOf(day), sender, sleep });

    expect(attemptsTo(owner.lineUserId)).toHaveLength(1);
    const [digest] = await storedDigests(owner.id);
    expect(digest).toMatchObject({ status: "failed", attempts: 1 });
  });

  it("keeps the digest pending when LINE push is not configured", async () => {
    const day = "2028-01-06";
    const { sleep } = fakeSleep();
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: day });
    await recordDigests(day);

    await runDigestRetry({
      now: retryTimeOf(day),
      sender: notConfiguredSender,
      sleep,
    });

    const [digest] = await storedDigests(owner.id);
    expect(digest).toMatchObject({ status: "pending", attempts: 1 });
  });

  it("records nothing: an item created after the morning run is not sent by the retry", async () => {
    const day = "2028-01-07";
    const { sender, sentTo } = fakeSender();
    const owner = await createLinkedUser();
    await runDigest({ now: morningOf(day), sender });
    await itemOf(owner, { title: "繳房租", nextDueDate: day });

    await runDigestRetry({ now: retryTimeOf(day), sender });

    expect(sentTo(owner.lineUserId)).toEqual([]);
    expect(await storedDigests(owner.id)).toEqual([]);
  });

  it("does not send again a digest the morning run already sent", async () => {
    const day = "2028-01-10";
    const { sender, attemptsTo } = fakeSender();
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: day });
    await runDigest({ now: morningOf(day), sender });

    await runDigestRetry({ now: retryTimeOf(day), sender });

    expect(attemptsTo(owner.lineUserId)).toHaveLength(1);
    const [digest] = await storedDigests(owner.id);
    expect(digest!.status).toBe("accepted");
  });

  it("leaves out items dealt with since the morning, and marks the digest skipped when nothing is left", async () => {
    const day = "2028-01-11";
    const { sender, attemptsTo, failFor, recover } = fakeSender();
    const { sleep } = fakeSleep();
    const owner = await createLinkedUser();
    const rent = await itemOf(owner, { title: "繳房租", nextDueDate: day });
    failFor(owner.lineUserId);
    await runDigest({ now: morningOf(day), sender, sleep });
    recover(owner.lineUserId);
    await db
      .update(maintenanceItems)
      .set({ nextDueDate: addDays(day, 30) })
      .where(eq(maintenanceItems.id, rent.id));

    const result = await runDigestRetry({
      now: retryTimeOf(day),
      sender,
      sleep,
    });

    expect(result.skipped).toBeGreaterThanOrEqual(1);
    expect(attemptsTo(owner.lineUserId)).toHaveLength(MAX_SEND_ATTEMPTS);
    const [digest] = await storedDigests(owner.id);
    expect(digest!.status).toBe("skipped");
  });

  it("sends one message when the morning run and the retry run overlap", async () => {
    const day = "2028-01-12";
    const { sender, sentTo } = fakeSender();
    const { sleep } = fakeSleep();
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: day });
    await recordDigests(day);

    await Promise.all([
      sendPendingDigests(day, sender, { sleep }),
      runDigestRetry({ now: retryTimeOf(day), sender, sleep }),
    ]);

    const [sent, ...more] = sentTo(owner.lineUserId);
    expect(more).toEqual([]);
    const [digest] = await storedDigests(owner.id);
    expect(sent!.retryKey).toBe(digest!.retryKey);
    expect(digest!.status).toBe("accepted");
  });

  it("never marks failed a digest that an overlapping run accepted meanwhile", async () => {
    const day = "2028-01-13";
    const { sleep } = fakeSleep();
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: day });
    await recordDigests(day);

    const result = await runDigestRetry({
      now: retryTimeOf(day),
      sleep,
      sender: {
        async send(message) {
          if (message.to !== owner.lineUserId)
            return { providerMessageId: null };
          // The other run accepts the digest while this attempt fails.
          await db
            .update(digests)
            .set({ status: "accepted", providerMessageId: "other-run" })
            .where(eq(digests.userId, owner.id));
          throw new DigestSendError("rejected", false);
        },
      },
    });

    expect(result.failed).toBe(0);
    const [digest] = await storedDigests(owner.id);
    expect(digest).toMatchObject({
      status: "accepted",
      providerMessageId: "other-run",
      lastError: null,
    });
  });
});

describe("the run's time budget", () => {
  // Every send attempt takes this long on the fake clock, like a LINE
  // request that runs into its 10 s timeout.
  const attemptTakes = (ms: number) => {
    const { clock, advance } = fakeClock();
    return { clock, ...fakeSender({ onAttempt: () => advance(ms) }) };
  };

  /** Three linked users, each with one pending digest of `day`, in order. */
  async function threePendingDigests(day: string) {
    const owners = [];
    for (const title of ["繳房租", "繳電費", "繳水費"]) {
      const owner = await createLinkedUser();
      const item = await itemOf(owner, { title, nextDueDate: day });
      await digestOf(owner, { digestDate: day, itemIds: [item.id] });
      owners.push(owner);
    }
    return owners as [LinkedTestUser, LinkedTestUser, LinkedTestUser];
  }

  it("US-16-AC6 when the morning run is running out of time, the digests it has not reached are sent by the 11:00 retry, and none twice", async () => {
    const day = "2028-03-01";
    const { sleep } = fakeSleep();
    const { clock, sender, sentTo, attemptsTo } = attemptTakes(50_000);
    const [first, second, third] = await threePendingDigests(day);

    // One at a time, a send may start until 60 s before the deadline: at
    // 0 s and 50 s, not at 100 s.
    const morning = await runDigest({
      now: morningOf(day),
      sender,
      sleep,
      clock,
      deadline: 120_000,
      concurrency: 1,
    });

    expect(morning).toMatchObject({ sent: 2, outOfTime: 1 });
    expect(sentTo(first.lineUserId)).toHaveLength(1);
    expect(sentTo(second.lineUserId)).toHaveLength(1);
    expect(attemptsTo(third.lineUserId)).toEqual([]);
    const [waiting] = await storedDigests(third.id);
    expect(waiting).toMatchObject({ status: "pending", attempts: 0 });

    const retry = await runDigestRetry({
      now: retryTimeOf(day),
      sender,
      sleep,
    });

    expect(retry).toMatchObject({ sent: 1, outOfTime: 0 });
    expect(sentTo(first.lineUserId)).toHaveLength(1);
    expect(sentTo(second.lineUserId)).toHaveLength(1);
    expect(sentTo(third.lineUserId).map(({ retryKey }) => retryKey)).toEqual([
      waiting!.retryKey,
    ]);
    const [sent] = await storedDigests(third.id);
    expect(sent!.status).toBe("accepted");
  });

  it("US-16-AC7 when the retry run is running out of time too, the digests it has not reached are marked failed and the notice shows", async () => {
    const day = "2028-04-01";
    const { sleep } = fakeSleep();
    const { clock, sender, attemptsTo, failFor } = attemptTakes(10_000);
    const owners = await threePendingDigests(day);
    for (const { lineUserId } of owners) failFor(lineUserId);
    const [first, second, third] = owners;

    // LINE times out: each digest takes 3 attempts, 30 s. Sends start at
    // 0 s and 30 s; at 60 s only 40 s are left.
    const result = await runDigestRetry({
      now: retryTimeOf(day),
      sender,
      sleep,
      clock,
      deadline: 100_000,
      concurrency: 1,
    });

    expect(result).toMatchObject({ failed: 2, outOfTime: 1 });
    for (const owner of [first, second]) {
      expect(attemptsTo(owner.lineUserId)).toHaveLength(MAX_SEND_ATTEMPTS);
      const [digest] = await storedDigests(owner.id);
      expect(digest).toMatchObject({
        status: "failed",
        attempts: MAX_SEND_ATTEMPTS,
      });
    }
    expect(attemptsTo(third.lineUserId)).toEqual([]);
    const [notReached] = await storedDigests(third.id);
    expect(notReached).toMatchObject({
      status: "failed",
      attempts: 0,
      lastError: OUT_OF_TIME,
    });
    expect(await hasFailedDigest(third.id, day)).toBe(true);
  });

  it("still marks skipped, not failed, a digest it has no time for when there is nothing to send", async () => {
    const day = "2028-05-01";
    const { sleep } = fakeSleep();
    const { clock, sender, attemptsTo } = attemptTakes(0);
    const [paused, waiting] = await threePendingDigests(day);
    await db
      .update(user)
      .set({ digestPaused: true })
      .where(eq(user.id, paused.id));

    await runDigestRetry({
      now: retryTimeOf(day),
      sender,
      sleep,
      clock,
      deadline: 0,
    });

    expect(attemptsTo(paused.lineUserId)).toEqual([]);
    expect(attemptsTo(waiting.lineUserId)).toEqual([]);
    expect((await storedDigests(paused.id))[0]!.status).toBe("skipped");
    expect((await storedDigests(waiting.id))[0]!.status).toBe("failed");
  });

  it("leaves a digest it has no time for pending in the morning run, without counting an attempt", async () => {
    const day = "2028-06-01";
    const { clock, sender, attemptsTo } = attemptTakes(0);
    const [owner] = await threePendingDigests(day);

    const result = await runDigest({
      now: morningOf(day),
      sender,
      clock,
      deadline: SEND_RESERVE_MS - 1,
    });

    expect(result).toMatchObject({ sent: 0, failed: 0, outOfTime: 3 });
    expect(attemptsTo(owner.lineUserId)).toEqual([]);
    expect((await storedDigests(owner.id))[0]).toMatchObject({
      status: "pending",
      attempts: 0,
      lastError: null,
    });
  });
});

describe("sending at once", () => {
  it("sends up to SEND_CONCURRENCY digests at the same time, each once", async () => {
    const day = "2028-07-01";
    const owners: LinkedTestUser[] = [];
    for (let i = 0; i < SEND_CONCURRENCY * 2; i += 1) {
      const owner = await createLinkedUser();
      const item = await itemOf(owner, { title: "繳房租", nextDueDate: day });
      await digestOf(owner, { digestDate: day, itemIds: [item.id] });
      owners.push(owner);
    }
    const mine = new Set(owners.map(({ lineUserId }) => lineUserId));
    const sentTo: string[] = [];
    let underWay = 0;
    let mostAtOnce = 0;

    const result = await sendPendingDigests(day, {
      async send(message) {
        if (!mine.has(message.to)) return { providerMessageId: null };
        underWay += 1;
        mostAtOnce = Math.max(mostAtOnce, underWay);
        // Long enough for every worker to start its own send meanwhile.
        await new Promise((resolve) => setTimeout(resolve, 50));
        underWay -= 1;
        sentTo.push(message.to);
        return { providerMessageId: null };
      },
    });

    expect(mostAtOnce).toBe(SEND_CONCURRENCY);
    expect(result.sent).toBe(owners.length);
    expect(sentTo.toSorted()).toEqual([...mine].toSorted());
  });
});
