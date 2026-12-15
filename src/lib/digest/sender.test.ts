import { describe, expect, it } from "vitest";

import {
  digestIdempotencyKey,
  getDigestSender,
  SenderNotConfiguredError,
} from "./sender";

describe("digestIdempotencyKey", () => {
  it("is digest:{user_id}:{date}", () => {
    expect(
      digestIdempotencyKey(
        "2f9c1a4e-0000-4000-8000-000000000001",
        "2026-12-11",
      ),
    ).toBe("digest:2f9c1a4e-0000-4000-8000-000000000001:2026-12-11");
  });
});

describe("getDigestSender", () => {
  it("fails every send until a real provider is configured", async () => {
    const send = getDigestSender().send(
      {
        to: "a@example.test",
        digestDate: "2026-12-11",
        today: [],
        upcoming: [],
      },
      { idempotencyKey: "digest:u:2026-12-11" },
    );
    await expect(send).rejects.toBeInstanceOf(SenderNotConfiguredError);
  });
});
