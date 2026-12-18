import { createHmac } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { digests, lineLinks } from "@/db/schema";
import { hasFailedDigest } from "@/features/account/server/digest-alert";
import { getSettings } from "@/features/account/server/settings";
import { recordDigests } from "@/lib/digest/run";
import { lineLinkOf, randomLineUserId } from "@/test/db/test-line-links";
import { itemOf } from "@/test/db/test-reminders";
import { createTestUser } from "@/test/db/test-users";

import { POST } from "./route";

const SECRET = "messaging-channel-secret";
const RECORDED_AT = new Date("2026-12-10T00:00:00Z");

beforeEach(() => {
  vi.stubEnv("LINE_MESSAGING_CHANNEL_SECRET", SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const event = (type: string, lineUserId: string, at: Date) => ({
  type,
  mode: "active",
  timestamp: at.getTime(),
  source: { type: "user", userId: lineUserId },
  webhookEventId: "01HXXXXXXXXXXXXXXXXXXXXXXX",
  deliveryContext: { isRedelivery: false },
});

function webhook(
  events: unknown[],
  sign: (body: string) => string | null = (body) =>
    createHmac("sha256", SECRET).update(body).digest("base64"),
  raw?: string,
): Promise<Response> {
  const body = raw ?? JSON.stringify({ destination: "Ubot", events });
  const signature = sign(body);
  return POST(
    new Request("http://localhost/api/line/webhook", {
      method: "POST",
      headers: signature === null ? {} : { "x-line-signature": signature },
      body,
    }),
    undefined,
  );
}

async function friendStateOf(userId: string) {
  const [row] = await db
    .select({ isFriend: lineLinks.isFriend, at: lineLinks.friendStatusAt })
    .from(lineLinks)
    .where(eq(lineLinks.userId, userId));
  return row;
}

async function linkedFriend() {
  const owner = await createTestUser();
  const link = await lineLinkOf(owner, {
    isFriend: true,
    friendStatusAt: RECORDED_AT,
  });
  return { owner, link };
}

const LATER = new Date("2026-12-11T00:00:00Z");

async function digestDaysOf(userId: string) {
  const rows = await db
    .select({ day: digests.digestDate })
    .from(digests)
    .where(eq(digests.userId, userId));
  return rows.map(({ day }) => day);
}

describe("POST /api/line/webhook", () => {
  it("records unfollow (blocked) and follow (unblocked) for the linked user", async () => {
    const { owner, link } = await linkedFriend();

    expect(
      (await webhook([event("unfollow", link.lineUserId, LATER)])).status,
    ).toBe(200);
    expect(await friendStateOf(owner.id)).toEqual({
      isFriend: false,
      at: LATER,
    });

    const evenLater = new Date("2026-12-12T00:00:00Z");
    await webhook([event("follow", link.lineUserId, evenLater)]);
    expect(await friendStateOf(owner.id)).toEqual({
      isFriend: true,
      at: evenLater,
    });
  });

  it("US-27-AC2 after a block (unfollow) no digest is created, no failure is shown, and settings show it", async () => {
    const { owner, link } = await linkedFriend();
    const day = "2027-05-01";
    await itemOf(owner, { title: "繳房租", nextDueDate: day });

    await webhook([event("unfollow", link.lineUserId, LATER)]);
    await recordDigests(day);

    expect(await digestDaysOf(owner.id)).toEqual([]);
    expect(await hasFailedDigest(owner.id, day)).toBe(false);
    expect((await getSettings(owner.id)).line.status).toBe("not_friend");
  });

  it("US-27-AC3 after an unblock (follow) the next run creates the digest again", async () => {
    const { owner, link } = await linkedFriend();
    await itemOf(owner, { title: "繳房租", nextDueDate: "2027-05-02" });
    await webhook([event("unfollow", link.lineUserId, LATER)]);
    await recordDigests("2027-05-01");

    await webhook([
      event("follow", link.lineUserId, new Date("2026-12-12T00:00:00Z")),
    ]);
    await recordDigests("2027-05-02");

    expect(await digestDaysOf(owner.id)).toEqual(["2027-05-02"]);
    expect((await getSettings(owner.id)).line.status).toBe("linked");
  });

  it("US-27-AC4 answers 401 to a wrong or missing signature and handles no event", async () => {
    const { owner, link } = await linkedFriend();
    const unfollow = [event("unfollow", link.lineUserId, LATER)];

    for (const sign of [
      () => null,
      () => "",
      (body: string) =>
        createHmac("sha256", "another-secret").update(body).digest("base64"),
    ]) {
      expect((await webhook(unfollow, sign)).status).toBe(401);
    }
    // With no secret configured, even LINE's own signature is refused.
    vi.stubEnv("LINE_MESSAGING_CHANNEL_SECRET", "");
    expect((await webhook(unfollow)).status).toBe(401);

    expect(await friendStateOf(owner.id)).toEqual({
      isFriend: true,
      at: RECORDED_AT,
    });
  });

  it("US-27-AC5 ignores follow or unfollow events older than the recorded state", async () => {
    const { owner, link } = await linkedFriend();
    const earlier = new Date("2026-12-09T23:59:59Z");

    await webhook([
      event("unfollow", link.lineUserId, earlier),
      event("unfollow", link.lineUserId, RECORDED_AT),
    ]);

    expect(await friendStateOf(owner.id)).toEqual({
      isFriend: true,
      at: RECORDED_AT,
    });
  });

  it("applies the events of one body in order", async () => {
    const { owner, link } = await linkedFriend();
    const at = (hour: number) => new Date(`2026-12-11T0${hour}:00:00Z`);

    await webhook([
      event("unfollow", link.lineUserId, at(1)),
      event("follow", link.lineUserId, at(2)),
    ]);

    expect(await friendStateOf(owner.id)).toEqual({
      isFriend: true,
      at: at(2),
    });
  });

  it("drops events of LINE accounts that are linked to no one, storing nothing", async () => {
    const stranger = randomLineUserId();

    const response = await webhook([event("follow", stranger, LATER)]);

    expect(response.status).toBe(200);
    expect(
      await db
        .select()
        .from(lineLinks)
        .where(eq(lineLinks.lineUserId, stranger)),
    ).toEqual([]);
  });

  it("answers 200 to LINE's Verify request (no events) and to other events", async () => {
    const { owner, link } = await linkedFriend();

    expect((await webhook([])).status).toBe(200);
    expect(
      (await webhook([event("message", link.lineUserId, LATER)])).status,
    ).toBe(200);
    expect(await friendStateOf(owner.id)).toEqual({
      isFriend: true,
      at: RECORDED_AT,
    });
  });

  it("answers 200 to a signed body that is not JSON", async () => {
    const response = await webhook([], undefined, "not json");

    expect(response.status).toBe(200);
  });
});
