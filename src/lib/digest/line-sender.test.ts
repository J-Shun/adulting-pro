// The LINE sender against a mocked Messaging API: nothing is pushed.
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockApi } from "@/test/msw/server";

import { digestFlexMessage } from "./flex";
import { createLineSender, getDigestSender } from "./line-sender";
import {
  DigestSendError,
  isRetryable,
  notConfiguredSender,
  QuotaExceededError,
  type DigestMessage,
} from "./sender";

const api = mockApi();
const PUSH_URL = "https://api.line.me/v2/bot/message/push";
const APP_URL = "https://adulting.example.test";
const RETRY_KEY = "2f9c1a4e-0000-4000-8000-000000000001";

const message: DigestMessage = {
  to: "U0123456789abcdef0123456789abcdef",
  digestDate: "2026-12-15",
  today: [
    {
      itemId: "a",
      title: "繳房租",
      dueDate: "2026-12-15",
      status: { status: "due_soon", daysLeft: 0 },
      node: "due",
    },
  ],
  upcoming: [],
};

const send = () =>
  createLineSender({ accessToken: "access-token", appUrl: APP_URL }).send(
    message,
    { retryKey: RETRY_KEY },
  );

async function failureOf(
  answer: () => Response | Promise<Response>,
): Promise<DigestSendError> {
  api.use(http.post(PUSH_URL, answer));
  const error = await send().then(
    () => expect.unreachable("the send should fail"),
    (error: unknown) => error,
  );
  expect(error).toBeInstanceOf(DigestSendError);
  return error as DigestSendError;
}

beforeEach(() => {
  vi.stubEnv("LINE_API_BASE_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createLineSender", () => {
  it("pushes the digest's card to the linked LINE account", async () => {
    let body: unknown;
    api.use(
      http.post(PUSH_URL, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ sentMessages: [{ id: "123" }] });
      }),
    );

    await expect(send()).resolves.toEqual({ providerMessageId: "123" });
    expect(body).toEqual({
      to: message.to,
      messages: [digestFlexMessage(message, APP_URL)],
    });
  });

  it.each([
    [429, "The API rate limit has been exceeded. Try again later."],
    [500, "Internal server error"],
    [503, "Service unavailable"],
  ])("lets the job retry a %i (%s)", async (status, text) => {
    const error = await failureOf(() =>
      HttpResponse.json({ message: text }, { status }),
    );

    expect(isRetryable(error)).toBe(true);
    expect(error.message).toContain(text);
  });

  it("lets the job retry when LINE cannot be reached", async () => {
    expect(isRetryable(await failureOf(() => HttpResponse.error()))).toBe(true);
  });

  it.each([
    [400, "Failed to send messages"],
    [401, "Authentication failed"],
  ])("does not retry a %i (%s)", async (status, text) => {
    const error = await failureOf(() =>
      HttpResponse.json({ message: text }, { status }),
    );

    expect(isRetryable(error)).toBe(false);
    expect(error).not.toBeInstanceOf(QuotaExceededError);
  });

  it("tells a used-up monthly quota apart from the rate limit", async () => {
    const error = await failureOf(() =>
      HttpResponse.json(
        { message: "You have reached your monthly limit." },
        { status: 429 },
      ),
    );

    expect(error).toBeInstanceOf(QuotaExceededError);
    expect(isRetryable(error)).toBe(false);
  });
});

describe("getDigestSender", () => {
  beforeEach(() => {
    vi.stubEnv("LINE_MESSAGING_ACCESS_TOKEN", "access-token");
    vi.stubEnv("APP_URL", APP_URL);
  });

  it("pushes through LINE when the token and the site address are set", () => {
    expect(getDigestSender()).not.toBe(notConfiguredSender);
  });

  it.each(["LINE_MESSAGING_ACCESS_TOKEN", "APP_URL"])(
    "sends nothing while %s is missing",
    (name) => {
      vi.stubEnv(name, "");
      expect(getDigestSender()).toBe(notConfiguredSender);
    },
  );

  it("sends nothing when APP_URL is not a URL", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("APP_URL", "localhost");

    expect(getDigestSender()).toBe(notConfiguredSender);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
