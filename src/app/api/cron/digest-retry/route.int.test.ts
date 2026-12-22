import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { DigestRetryResult } from "@/lib/digest/run";
import { apiRequest, bodyOf, errorOf } from "@/test/api/test-requests";
import { digestOf, storedDigests } from "@/test/db/test-digests";
import { itemOf } from "@/test/db/test-reminders";
import { createLinkedUser } from "@/test/db/test-line-links";
import { fakeSender } from "@/test/digest/fake-sender";

import { GET } from "./route";

const fake = vi.hoisted(() => ({
  current: undefined as ReturnType<typeof fakeSender> | undefined,
}));

vi.mock("@/lib/digest/line-sender", () => ({
  getDigestSender: () => fake.current!.sender,
}));

// Its own day, not the shared TODAY: the job sends every pending digest of
// the day, and other test files run alongside on TODAY.
const DAY = "2029-02-14";

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${DAY}T03:05:00Z`));
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  fake.current = fakeSender();
  vi.stubEnv("CRON_SECRET", "test-cron-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function cronRequest(authorization?: string): Request {
  const request = apiRequest("/api/cron/digest-retry");
  if (authorization !== undefined) {
    request.headers.set("authorization", authorization);
  }
  return request;
}

describe("GET /api/cron/digest-retry", () => {
  it("refuses a request without the cron secret and sends nothing", async () => {
    const owner = await createLinkedUser();
    const rent = await itemOf(owner, { title: "繳房租", nextDueDate: DAY });
    await digestOf(owner, { digestDate: DAY, itemIds: [rent.id] });

    for (const authorization of [undefined, "Bearer wrong"]) {
      const response = await GET(cronRequest(authorization), undefined);
      expect(response.status).toBe(401);
      expect((await errorOf(response)).code).toBe("unauthorized");
    }

    expect(fake.current!.attemptsTo(owner.lineUserId)).toEqual([]);
    const [digest] = await storedDigests(owner.id);
    expect(digest!.status).toBe("pending");
  });

  it("sends today's pending digests with the secret and answers with counts only", async () => {
    const owner = await createLinkedUser();
    const rent = await itemOf(owner, { title: "繳房租", nextDueDate: DAY });
    await digestOf(owner, { digestDate: DAY, itemIds: [rent.id] });

    const response = await GET(
      cronRequest("Bearer test-cron-secret"),
      undefined,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await bodyOf<DigestRetryResult>(response);
    expect(body).toEqual({
      date: DAY,
      sent: expect.any(Number),
      failed: expect.any(Number),
      skipped: expect.any(Number),
      held: expect.any(Number),
      outOfTime: expect.any(Number),
    });
    expect(fake.current!.sentTo(owner.lineUserId)).toHaveLength(1);
    const [digest] = await storedDigests(owner.id);
    expect(digest!.status).toBe("accepted");
  });
});
