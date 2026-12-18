import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { friendEventsOf, isValidSignature } from "./webhook";

const SECRET = "channel-secret";
const sign = (body: string, secret = SECRET) =>
  createHmac("sha256", secret).update(body).digest("base64");

describe("isValidSignature", () => {
  const body = JSON.stringify({ destination: "U1", events: [] });

  it("accepts the HMAC-SHA256 of the exact body", () => {
    expect(isValidSignature(body, sign(body), SECRET)).toBe(true);
  });

  it("accepts a body with non-ASCII text signed as UTF-8", () => {
    const text = JSON.stringify({ events: [{ message: "封鎖了" }] });
    expect(isValidSignature(text, sign(text), SECRET)).toBe(true);
  });

  it.each([
    ["no signature", null],
    ["an empty signature", ""],
    ["another secret", sign(body, "other-secret")],
    ["a signature of another body", sign(`${body} `)],
    ["a truncated signature", sign(body).slice(0, 20)],
  ])("refuses %s", (_, signature) => {
    expect(isValidSignature(body, signature, SECRET)).toBe(false);
  });
});

describe("friendEventsOf", () => {
  const event = (type: string, overrides: Record<string, unknown> = {}) => ({
    type,
    timestamp: 1_765_000_000_000,
    source: { type: "user", userId: "U1" },
    ...overrides,
  });

  it("keeps follow and unfollow from users, in order", () => {
    expect(
      friendEventsOf({
        events: [event("unfollow"), event("follow", { timestamp: 1 })],
      }),
    ).toEqual([
      { lineUserId: "U1", isFriend: false, at: new Date(1_765_000_000_000) },
      { lineUserId: "U1", isFriend: true, at: new Date(1) },
    ]);
  });

  it("leaves out other events, other sources and unknown shapes", () => {
    expect(
      friendEventsOf({
        events: [
          event("message"),
          event("follow", { source: { type: "group", userId: "U1" } }),
          event("follow", { source: undefined }),
          event("follow", { timestamp: "yesterday" }),
          "not an event",
        ],
      }),
    ).toEqual([]);
  });

  it("gives nothing for a body that is not a webhook body", () => {
    expect(friendEventsOf(null)).toEqual([]);
    expect(friendEventsOf({ events: "none" })).toEqual([]);
  });
});
