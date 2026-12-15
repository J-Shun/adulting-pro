import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DigestRunResult } from "@/lib/digest/run";
import { apiRequest, bodyOf, errorOf } from "@/test/api/test-requests";
import { freezeToday, TODAY } from "@/test/api/test-today";
import { storedDigests } from "@/test/db/test-digests";
import { itemOf } from "@/test/db/test-reminders";
import { createTestUser } from "@/test/db/test-users";
import { fakeSender } from "@/test/digest/fake-sender";

import { GET } from "./route";

const fake = vi.hoisted(() => ({
  current: undefined as ReturnType<typeof fakeSender> | undefined,
}));

vi.mock("@/lib/digest/sender", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/digest/sender")>()),
  getDigestSender: () => fake.current!.sender,
}));

freezeToday();

beforeEach(() => {
  fake.current = fakeSender();
  vi.stubEnv("CRON_SECRET", "test-cron-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function cronRequest(authorization?: string): Request {
  const request = apiRequest("/api/cron/digest");
  if (authorization !== undefined) {
    request.headers.set("authorization", authorization);
  }
  return request;
}

describe("GET /api/cron/digest", () => {
  it("refuses a request without the cron secret and runs nothing", async () => {
    const owner = await createTestUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: TODAY });

    for (const authorization of [undefined, "Bearer wrong"]) {
      const response = await GET(cronRequest(authorization), undefined);
      expect(response.status).toBe(401);
      expect((await errorOf(response)).code).toBe("unauthorized");
    }

    expect(await storedDigests(owner.id)).toEqual([]);
  });

  it("runs today's digest with the secret and answers with counts only", async () => {
    const owner = await createTestUser();
    await itemOf(owner, { title: "繳房租", nextDueDate: TODAY });

    const response = await GET(
      cronRequest("Bearer test-cron-secret"),
      undefined,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await bodyOf<DigestRunResult>(response);
    expect(body).toEqual({
      date: TODAY,
      digestsCreated: expect.any(Number),
      nodesCreated: expect.any(Number),
      errors: expect.any(Number),
      sent: expect.any(Number),
      failed: expect.any(Number),
      skipped: expect.any(Number),
      held: expect.any(Number),
    });
    expect(fake.current!.sentTo(owner.email)).toHaveLength(1);
  });
});
