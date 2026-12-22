// The digest job with the real LINE sender: a real database, and LINE's
// push API mocked. Each test has its own day, since a run sends every
// pending digest of the day.
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { storedDigests } from "@/test/db/test-digests";
import {
  createLinkedUser,
  type LinkedTestUser,
} from "@/test/db/test-line-links";
import { itemOf } from "@/test/db/test-reminders";
import { createTestUser } from "@/test/db/test-users";
import { fakeSleep } from "@/test/digest/fake-sender";
import { mockApi } from "@/test/msw/server";

import { createLineSender } from "./line-sender";
import {
  MAX_SEND_ATTEMPTS,
  runDigest,
  runDigestRetry,
  SEND_CONCURRENCY,
} from "./run";

const api = mockApi();
const { sleep } = fakeSleep();
const sender = createLineSender({
  accessToken: "access-token",
  appUrl: "https://adulting.example.test",
});

interface Push {
  to: string;
  retryKey: string | null;
}

/** Answers each push with `answer(n)`, n counting from 1; lists them all. */
function linePushes(answer: (attempt: number) => Response): Push[] {
  const pushes: Push[] = [];
  api.use(
    http.post(
      "https://api.line.me/v2/bot/message/push",
      async ({ request }) => {
        const { to } = (await request.json()) as { to: string };
        pushes.push({ to, retryKey: request.headers.get("x-line-retry-key") });
        return answer(pushes.length);
      },
    ),
  );
  return pushes;
}

const accepted = (id: string) => HttpResponse.json({ sentMessages: [{ id }] });

beforeEach(() => {
  vi.stubEnv("LINE_API_BASE_URL", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the daily digest through LINE", () => {
  it("US-15-AC1 pushes to the user's own linked LINE account, and creates no digest for a user without one", async () => {
    const day = "2029-06-04";
    const now = new Date(`${day}T00:05:00Z`);
    const pushes = linePushes(() => accepted("msg-1"));
    const linked = await createLinkedUser();
    const unlinked = await createTestUser();
    await itemOf(linked, { title: "繳房租", nextDueDate: day });
    await itemOf(unlinked, { title: "繳房租", nextDueDate: day });

    await runDigest({ now, sender, sleep });

    expect(pushes.map(({ to }) => to)).toEqual([linked.lineUserId]);
    const [digest] = await storedDigests(linked.id);
    expect(digest).toMatchObject({
      status: "accepted",
      providerMessageId: "msg-1",
    });
    expect(await storedDigests(unlinked.id)).toEqual([]);
  });

  it("US-16-AC4 every push of a digest carries the same retry key, and a 409 marks it sent", async () => {
    const day = "2029-06-11";
    // The morning's pushes fail on our side, though LINE took one of them.
    const pushes = linePushes((attempt) =>
      attempt <= MAX_SEND_ATTEMPTS
        ? HttpResponse.json({ message: "error" }, { status: 500 })
        : HttpResponse.json(
            {
              message: "The retry key is already accepted",
              sentMessages: [{ id: "earlier" }],
            },
            { status: 409 },
          ),
    );
    const owner = await createLinkedUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: day });

    await runDigest({ now: new Date(`${day}T00:05:00Z`), sender, sleep });
    await runDigestRetry({ now: new Date(`${day}T03:05:00Z`), sender, sleep });

    const [digest] = await storedDigests(owner.id);
    expect(pushes).toEqual(
      Array.from({ length: MAX_SEND_ATTEMPTS + 1 }, () => ({
        to: owner.lineUserId,
        retryKey: digest!.retryKey,
      })),
    );
    expect(digest).toMatchObject({
      status: "accepted",
      providerMessageId: "earlier",
      lastError: null,
    });
  });

  it("US-16-AC5 a used-up monthly quota is not retried and stops the run; the retry job then marks the digests failed", async () => {
    const day = "2029-06-18";
    const pushes = linePushes(() =>
      HttpResponse.json(
        { message: "You have reached your monthly limit." },
        { status: 429 },
      ),
    );
    // More users than the run sends to at once.
    const owners: LinkedTestUser[] = [];
    for (let i = 0; i < SEND_CONCURRENCY + 2; i += 1) {
      const owner = await createLinkedUser();
      await itemOf(owner, { title: "繳房租", nextDueDate: day });
      owners.push(owner);
    }
    const digestsOfAll = async () =>
      (await Promise.all(owners.map(({ id }) => storedDigests(id)))).flat();
    const statuses = async () =>
      new Set((await digestsOfAll()).map(({ status }) => status));

    await runDigest({ now: new Date(`${day}T00:05:00Z`), sender, sleep });

    // Each push tried once; after the first answer no new push starts, so
    // only those already under way went out.
    const morning = pushes.length;
    expect(morning).toBeGreaterThanOrEqual(1);
    expect(morning).toBeLessThanOrEqual(SEND_CONCURRENCY);
    expect(new Set(pushes.map(({ to }) => to)).size).toBe(morning);
    expect(await statuses()).toEqual(new Set(["pending"]));

    await runDigestRetry({ now: new Date(`${day}T03:05:00Z`), sender, sleep });

    expect(pushes.length - morning).toBeLessThanOrEqual(SEND_CONCURRENCY);
    for (const digest of await digestsOfAll()) {
      expect(digest).toMatchObject({
        status: "failed",
        lastError: expect.stringContaining("monthly limit"),
      });
    }
  });
});
