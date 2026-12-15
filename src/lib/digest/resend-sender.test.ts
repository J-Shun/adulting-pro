// The Resend sender against a fake Resend client: nothing is sent.
import type { CreateEmailOptions, CreateEmailRequestOptions } from "resend";
import { describe, expect, it, vi } from "vitest";

import {
  createResendSender,
  getDigestSender,
  type ResendEmails,
} from "./resend-sender";
import {
  DigestSendError,
  isRetryable,
  notConfiguredSender,
  type DigestMessage,
} from "./sender";

const APP_URL = "https://adulting.example.test";
const FROM = "超越初級大人 <digest@example.test>";
const KEY = "digest:2f9c1a4e-0000-4000-8000-000000000001:2026-12-15";

const message: DigestMessage = {
  to: "owner@example.test",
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

type SendReply = Awaited<ReturnType<ResendEmails["emails"]["send"]>>;

/** A Resend client that answers every send with `reply`. */
function fakeClient(reply: SendReply) {
  const calls: [CreateEmailOptions, CreateEmailRequestOptions | undefined][] =
    [];
  const client: ResendEmails = {
    emails: {
      send: vi.fn(async (payload, options) => {
        calls.push([payload, options]);
        return reply;
      }),
    },
  };
  return { client, calls };
}

function errorReply(name: string, statusCode: number | null): SendReply {
  return {
    data: null,
    error: { name, statusCode, message: `${name} happened` },
    headers: null,
  } as SendReply;
}

async function sendWith(reply: SendReply) {
  const { client } = fakeClient(reply);
  const sender = createResendSender({ client, from: FROM, appUrl: APP_URL });
  return sender.send(message, { idempotencyKey: KEY });
}

async function failureOf(reply: SendReply): Promise<DigestSendError> {
  const error = await sendWith(reply).then(
    () => expect.unreachable("the send should fail"),
    (error: unknown) => error,
  );
  expect(error).toBeInstanceOf(DigestSendError);
  return error as DigestSendError;
}

describe("createResendSender", () => {
  it("sends the rendered digest to the user's address with the digest's idempotency key", async () => {
    const { client, calls } = fakeClient({
      data: { id: "re_123" },
      error: null,
      headers: null,
    });
    const sender = createResendSender({ client, from: FROM, appUrl: APP_URL });

    const result = await sender.send(message, { idempotencyKey: KEY });

    expect(result).toEqual({ providerMessageId: "re_123" });
    const [[payload, options]] = calls as [(typeof calls)[number]];
    expect(options).toEqual({ idempotencyKey: KEY });
    expect(payload).toMatchObject({
      from: FROM,
      to: "owner@example.test",
      subject: "今天有 1 件提醒・12/15（二）｜超越初級大人",
    });
    expect(payload.html).toContain(`${APP_URL}/dashboard`);
    expect(payload.text).toContain("繳房租");
  });

  it("counts 'same key, different content' as sent: an earlier attempt was accepted", async () => {
    expect(
      await sendWith(errorReply("invalid_idempotent_request", 409)),
    ).toEqual({ providerMessageId: null });
  });

  it.each([
    ["rate_limit_exceeded", 429],
    ["concurrent_idempotent_requests", 409],
    ["application_error", 500],
    ["internal_server_error", 500],
    ["service_unavailable", 503],
    // A failed fetch: the SDK answers without a status.
    ["application_error", null],
  ])("lets the job retry %s (%s)", async (name, status) => {
    const error = await failureOf(errorReply(name, status));
    expect(isRetryable(error)).toBe(true);
    expect(error.message).toContain(name);
  });

  it.each([
    ["validation_error", 403],
    ["invalid_from_address", 422],
    ["daily_quota_exceeded", 429],
    ["monthly_quota_exceeded", 429],
    ["missing_api_key", 401],
  ])("does not retry %s (%s)", async (name, status) => {
    expect(isRetryable(await failureOf(errorReply(name, status)))).toBe(false);
  });
});

describe("getDigestSender", () => {
  const configured = {
    RESEND_API_KEY: "re_test",
    EMAIL_FROM: FROM,
    APP_URL,
  };

  it("uses Resend when the key, sender address and site address are all set", () => {
    expect(getDigestSender(configured)).not.toBe(notConfiguredSender);
  });

  it.each(["RESEND_API_KEY", "EMAIL_FROM", "APP_URL"] as const)(
    "sends nothing while %s is missing",
    (name) => {
      expect(getDigestSender({ ...configured, [name]: "" })).toBe(
        notConfiguredSender,
      );
    },
  );

  it("sends nothing when APP_URL is not a URL", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(getDigestSender({ ...configured, APP_URL: "localhost" })).toBe(
      notConfiguredSender,
    );
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
