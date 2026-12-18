import { randomUUID } from "node:crypto";

import { eq, inArray, like } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import {
  account,
  digestNodes,
  digests,
  lineLinks,
  maintenanceItems,
  maintenanceLogs,
  session,
  starterPackBatches,
  user,
  verification,
} from "@/db/schema";
import { ApiError } from "@/lib/api/http";
import { digestOf } from "@/test/db/test-digests";
import { lineLinkOf } from "@/test/db/test-line-links";
import { itemOf } from "@/test/db/test-reminders";
import { createTestUser, type TestUser } from "@/test/db/test-users";

import {
  deleteAccount,
  REAUTH_WINDOW_MS,
  startAccountDeletion,
} from "./deletion";

afterEach(() => {
  vi.restoreAllMocks();
});

const CONFIRMED_AT = new Date("2026-12-16T02:00:00Z");
const later = (ms: number) => new Date(CONFIRMED_AT.getTime() + ms);

/** Every row of every table that belongs to `owner`. */
async function rowsOf(owner: TestUser) {
  const items = await db
    .select({ id: maintenanceItems.id })
    .from(maintenanceItems)
    .where(eq(maintenanceItems.userId, owner.id));
  const ownDigests = await db
    .select({ id: digests.id })
    .from(digests)
    .where(eq(digests.userId, owner.id));
  const itemIds = items.map((item) => item.id);
  const digestIds = ownDigests.map((digest) => digest.id);

  return {
    user: await db.select().from(user).where(eq(user.id, owner.id)),
    session: await db
      .select()
      .from(session)
      .where(eq(session.userId, owner.id)),
    account: await db
      .select()
      .from(account)
      .where(eq(account.userId, owner.id)),
    items,
    logs: await db
      .select()
      .from(maintenanceLogs)
      .where(eq(maintenanceLogs.userId, owner.id)),
    lineLinks: await db
      .select()
      .from(lineLinks)
      .where(eq(lineLinks.userId, owner.id)),
    digests: ownDigests,
    digestNodes:
      itemIds.length + digestIds.length === 0
        ? []
        : await db
            .select()
            .from(digestNodes)
            .where(
              itemIds.length > 0
                ? inArray(digestNodes.itemId, itemIds)
                : inArray(digestNodes.digestId, digestIds),
            ),
    batches: await db
      .select()
      .from(starterPackBatches)
      .where(eq(starterPackBatches.userId, owner.id)),
    intents: await db
      .select()
      .from(verification)
      .where(like(verification.identifier, `%${owner.id}%`)),
  };
}

/** A user with a row in every table the account owns. */
async function userWithEverything(): Promise<TestUser> {
  const owner = await createTestUser();
  const item = await itemOf(owner, {
    title: "繳房租",
    nextDueDate: "2026-12-20",
  });
  await db.insert(maintenanceLogs).values({
    itemId: item.id,
    userId: owner.id,
    completedOn: "2026-12-15",
    dueBefore: "2026-12-15",
  });
  await digestOf(owner, { digestDate: "2026-12-15", itemIds: [item.id] });
  await db.insert(starterPackBatches).values({
    userId: owner.id,
    id: randomUUID(),
    requestHash: "hash",
    createdItemIds: [item.id],
  });
  await lineLinkOf(owner);
  await db.insert(session).values({
    userId: owner.id,
    token: randomUUID(),
    expiresAt: later(24 * 60 * 60 * 1000),
    updatedAt: CONFIRMED_AT,
  });
  await db.insert(account).values({
    userId: owner.id,
    accountId: randomUUID(),
    providerId: "google",
    accessToken: "google-access-token",
    updatedAt: CONFIRMED_AT,
  });
  return owner;
}

async function statusOf(owner: TestUser) {
  const [row] = await db
    .select({ status: user.status })
    .from(user)
    .where(eq(user.id, owner.id));
  return row?.status;
}

describe("deleteAccount", () => {
  it("US-03-AC1 deletes nothing unless the user signed in with Google again within 5 minutes of confirming", async () => {
    const owner = await createTestUser();
    await startAccountDeletion(owner.id, CONFIRMED_AT);

    // Signed in again, but too late.
    await expect(
      deleteAccount({
        userId: owner.id,
        signedInAt: later(60_000),
        now: later(REAUTH_WINDOW_MS),
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    // In time, but with the session from before the confirmation.
    await startAccountDeletion(owner.id, CONFIRMED_AT);
    await expect(
      deleteAccount({
        userId: owner.id,
        signedInAt: later(-1),
        now: later(60_000),
      }),
    ).rejects.toMatchObject({ code: "forbidden" });

    expect(await statusOf(owner)).toBe("active");
  });

  it("US-03-AC2 leaves no row of the user in the database", async () => {
    const owner = await userWithEverything();
    const someoneElse = await userWithEverything();
    await startAccountDeletion(owner.id, CONFIRMED_AT);
    await startAccountDeletion(someoneElse.id, CONFIRMED_AT);
    const before = await rowsOf(owner);
    for (const rows of Object.values(before)) {
      expect(rows.length).toBeGreaterThan(0);
    }

    await deleteAccount({
      userId: owner.id,
      signedInAt: later(30_000),
      now: later(60_000),
    });

    for (const [table, rows] of Object.entries(await rowsOf(owner))) {
      expect({ table, rows }).toEqual({ table, rows: [] });
    }
    for (const rows of Object.values(await rowsOf(someoneElse))) {
      expect(rows.length).toBeGreaterThan(0);
    }
  });

  it("accepts a sign-in up to just before the 5 minutes are over", async () => {
    const owner = await createTestUser();
    await startAccountDeletion(owner.id, CONFIRMED_AT);

    await deleteAccount({
      userId: owner.id,
      signedInAt: CONFIRMED_AT,
      now: later(REAUTH_WINDOW_MS - 1),
    });

    expect(await statusOf(owner)).toBeUndefined();
  });

  it("refuses a user who never confirmed, such as another Google account", async () => {
    const confirmed = await createTestUser();
    const otherAccount = await createTestUser();
    await startAccountDeletion(confirmed.id, CONFIRMED_AT);

    const attempt = deleteAccount({
      userId: otherAccount.id,
      signedInAt: later(1000),
      now: later(2000),
    });

    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({ code: "forbidden" });
    expect(await statusOf(otherAccount)).toBe("active");
    expect(await statusOf(confirmed)).toBe("active");
  });

  it("starts the 5 minutes over when the user confirms again", async () => {
    const owner = await createTestUser();
    await startAccountDeletion(owner.id, CONFIRMED_AT);
    await startAccountDeletion(owner.id, later(4 * 60_000));

    await deleteAccount({
      userId: owner.id,
      signedInAt: later(5 * 60_000),
      now: later(6 * 60_000),
    });

    expect(await statusOf(owner)).toBeUndefined();
  });

  it("gives the account back when the deletion fails", async () => {
    const owner = await createTestUser();
    await startAccountDeletion(owner.id, CONFIRMED_AT);
    vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("lost"));

    await expect(
      deleteAccount({
        userId: owner.id,
        signedInAt: later(1000),
        now: later(2000),
      }),
    ).rejects.toThrow("lost");

    expect(await statusOf(owner)).toBe("active");
  });

  it("finishes the deletion of an account left deleting by a failed attempt", async () => {
    const owner = await createTestUser({ status: "deleting" });
    await startAccountDeletion(owner.id, CONFIRMED_AT);

    await deleteAccount({
      userId: owner.id,
      signedInAt: later(1000),
      now: later(2000),
    });

    expect(await statusOf(owner)).toBeUndefined();
  });
});
