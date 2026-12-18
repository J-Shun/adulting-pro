import { describe, expect, it } from "vitest";

import {
  DigestSendError,
  isRetryable,
  notConfiguredSender,
  QuotaExceededError,
  SenderNotConfiguredError,
} from "./sender";

describe("notConfiguredSender", () => {
  it("fails every send, so digests stay pending", async () => {
    const send = notConfiguredSender.send(
      {
        to: "U0123456789abcdef0123456789abcdef",
        digestDate: "2026-12-11",
        today: [],
        upcoming: [],
      },
      { retryKey: "2f9c1a4e-0000-4000-8000-000000000001" },
    );
    await expect(send).rejects.toBeInstanceOf(SenderNotConfiguredError);
  });
});

describe("isRetryable", () => {
  it("follows what a DigestSendError says", () => {
    expect(isRetryable(new DigestSendError("rate limited", true))).toBe(true);
    expect(isRetryable(new DigestSendError("bad request", false))).toBe(false);
  });

  it("never retries a used-up quota", () => {
    expect(isRetryable(new QuotaExceededError("monthly limit"))).toBe(false);
  });

  it("never retries a missing configuration", () => {
    expect(isRetryable(new SenderNotConfiguredError())).toBe(false);
  });

  it("retries any other error, such as the network failing", () => {
    expect(isRetryable(new TypeError("fetch failed"))).toBe(true);
  });
});
