import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { DigestAlertResponse } from "@/features/account/types";
import { addDays } from "@/lib/date";
import { runDigest, runDigestRetry } from "@/lib/digest/run";
import { apiRequest, bodyOf, errorOf } from "@/test/api/test-requests";
import { signInAs, signInAsNewUser, signOut } from "@/test/api/test-session";
import { digestOf, storedDigests } from "@/test/db/test-digests";
import { itemOf } from "@/test/db/test-reminders";
import { createLinkedUser } from "@/test/db/test-line-links";
import { createTestUser } from "@/test/db/test-users";
import { fakeSender, fakeSleep } from "@/test/digest/fake-sender";

import { GET } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

// Its own day, not the shared TODAY: US-16-AC3 runs the digest jobs, which
// send every pending digest of the day, and other test files run alongside.
const DAY = "2029-03-15";

/** 11:05 in Taipei: the retry job has just run. */
const AFTER_RETRY = new Date(`${DAY}T03:05:00Z`);

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AFTER_RETRY);
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  signOut();
});

async function alert(): Promise<DigestAlertResponse> {
  const response = await GET(apiRequest("/api/me/digest-alert"), undefined);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return bodyOf<DigestAlertResponse>(response);
}

describe("GET /api/me/digest-alert", () => {
  it("US-16-AC3 when the 11:00 retry still fails, the digest is marked failed and the signed-in user is told", async () => {
    const { sender, failFor } = fakeSender();
    const { sleep } = fakeSleep();
    const me = await createLinkedUser();
    await itemOf(me, { title: "繳房租", nextDueDate: DAY });
    failFor(me.lineUserId);

    await runDigest({ now: new Date(`${DAY}T00:05:00Z`), sender, sleep });
    await runDigestRetry({ now: AFTER_RETRY, sender, sleep });

    const [digest] = await storedDigests(me.id);
    expect(digest!.status).toBe("failed");
    signInAs(me);
    expect(await alert()).toEqual({ failedDigestDate: DAY });
  });

  it("tells nothing when today's digest is pending, accepted or skipped", async () => {
    for (const status of ["pending", "accepted", "skipped"] as const) {
      const me = await signInAsNewUser();
      await digestOf(me, { digestDate: DAY, status });

      expect(await alert()).toEqual({ failedDigestDate: null });
    }
  });

  it("tells nothing when there is no digest today, even if yesterday's failed", async () => {
    const me = await signInAsNewUser();
    await digestOf(me, { digestDate: addDays(DAY, -1), status: "failed" });

    expect(await alert()).toEqual({ failedDigestDate: null });
  });

  it("looks only at the signed-in user's own digest", async () => {
    const someoneElse = await createTestUser();
    await digestOf(someoneElse, { digestDate: DAY, status: "failed" });
    await signInAsNewUser();

    expect(await alert()).toEqual({ failedDigestDate: null });
  });

  it("never returns the provider's error", async () => {
    const me = await signInAsNewUser();
    await digestOf(me, {
      digestDate: DAY,
      status: "failed",
      lastError: "LINE push failed: 401 (Authentication failed)",
    });

    const response = await GET(apiRequest("/api/me/digest-alert"), undefined);

    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ failedDigestDate: DAY });
    expect(text).not.toContain("Authentication failed");
  });

  it("needs a session", async () => {
    const response = await GET(apiRequest("/api/me/digest-alert"), undefined);

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
  });
});
