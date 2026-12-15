// The real DigestSender: renders the digest email and sends it through
// Resend. The cron routes get it from getDigestSender(); tests pass a fake
// Resend client to createResendSender().
import "server-only";

import { Resend, type CreateEmailOptions, type ErrorResponse } from "resend";

import { renderDigestEmail } from "./email";
import {
  DigestSendError,
  notConfiguredSender,
  type DigestSender,
} from "./sender";

/** The part of the Resend client the sender uses. */
export interface ResendEmails {
  emails: Pick<Resend["emails"], "send">;
}

export interface ResendSenderConfig {
  client: ResendEmails;
  /** EMAIL_FROM, such as "超越初級大人 <digest@example.com>". */
  from: string;
  /** APP_URL: where the email's links point. */
  appUrl: string;
}

/**
 * Resend errors worth another try within the same run: rate limits, the
 * same key still being processed, and Resend or the network failing (the
 * SDK reports a failed fetch as application_error without a status). Quota
 * errors are 429 too, but no retry within seconds can fix them.
 */
const RETRYABLE_ERRORS: ReadonlySet<string> = new Set([
  "rate_limit_exceeded",
  "concurrent_idempotent_requests",
  "application_error",
  "internal_server_error",
]);

function isRetryableError(error: ErrorResponse): boolean {
  return (
    RETRYABLE_ERRORS.has(error.name) ||
    (error.statusCode !== null && error.statusCode >= 500)
  );
}

export function createResendSender({
  client,
  from,
  appUrl,
}: ResendSenderConfig): DigestSender {
  return {
    async send(message, { idempotencyKey }) {
      // Rendered on every attempt, so the content can differ between
      // attempts (see below).
      const { subject, html, text } = await renderDigestEmail(message, appUrl);
      const payload: CreateEmailOptions = {
        from,
        to: message.to,
        subject,
        html,
        text,
      };
      const { data, error } = await client.emails.send(payload, {
        idempotencyKey,
      });

      if (error) {
        // The key was used in the last 24 hours with a different body: an
        // earlier attempt that Resend accepted, though we did not hear back,
        // and whose content has changed since. The email went out (PRD 7).
        if (error.name === "invalid_idempotent_request") {
          return { providerMessageId: null };
        }
        throw new DigestSendError(
          `${error.name}${error.statusCode === null ? "" : ` (${error.statusCode})`}: ${error.message}`,
          isRetryableError(error),
        );
      }
      return { providerMessageId: data.id };
    },
  };
}

/**
 * The sender the cron routes use. Until RESEND_API_KEY, EMAIL_FROM and
 * APP_URL are all set, nothing is sent and digests stay pending.
 */
export function getDigestSender(
  env: Readonly<Record<string, string | undefined>> = process.env,
): DigestSender {
  const apiKey = env.RESEND_API_KEY;
  const from = env.EMAIL_FROM;
  const appUrl = env.APP_URL;
  if (!apiKey || !from || !appUrl) return notConfiguredSender;
  if (!URL.canParse(appUrl)) {
    console.error("digest: APP_URL is not a valid URL; not sending");
    return notConfiguredSender;
  }
  return createResendSender({ client: new Resend(apiKey), from, appUrl });
}
