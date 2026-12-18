// The real DigestSender: builds the Flex card and pushes it through the
// Official Account. The cron routes get it from getDigestSender().
import "server-only";

import { messagingAccessToken } from "@/lib/line/config";
import { LineApiError } from "@/lib/line/errors";
import { pushMessage } from "@/lib/line/messaging";

import { digestFlexMessage } from "./flex";
import {
  DigestSendError,
  notConfiguredSender,
  QuotaExceededError,
  type DigestSender,
} from "./sender";

export interface LineSenderConfig {
  /** LINE_MESSAGING_ACCESS_TOKEN. */
  accessToken: string;
  /** APP_URL: where the card's button points. */
  appUrl: string;
}

/** How LINE's 429 for a used-up monthly quota starts; other 429s pass. */
const MONTHLY_LIMIT = "You have reached your monthly limit";

/**
 * What the job should do about a push LINE did not accept. Worth another
 * try soon: no answer (status 0), 5xx and the rate limit. Not worth one:
 * the used-up quota and every other 4xx, such as a bad token or card.
 */
function sendErrorOf(error: LineApiError): DigestSendError {
  if (error.status === 429 && error.detail?.startsWith(MONTHLY_LIMIT)) {
    return new QuotaExceededError(error.message);
  }
  return new DigestSendError(
    error.message,
    error.status === 0 || error.status === 429 || error.status >= 500,
  );
}

export function createLineSender({
  accessToken,
  appUrl,
}: LineSenderConfig): DigestSender {
  return {
    async send(message, { retryKey }) {
      try {
        const providerMessageId = await pushMessage({
          to: message.to,
          message: digestFlexMessage(message, appUrl),
          retryKey,
          accessToken,
        });
        return { providerMessageId };
      } catch (error) {
        throw error instanceof LineApiError ? sendErrorOf(error) : error;
      }
    },
  };
}

/**
 * The sender the cron routes use. Until LINE_MESSAGING_ACCESS_TOKEN and
 * APP_URL are both set, nothing is pushed and digests stay pending.
 */
export function getDigestSender(): DigestSender {
  const accessToken = messagingAccessToken();
  const appUrl = process.env.APP_URL;
  if (!accessToken || !appUrl) return notConfiguredSender;
  if (!URL.canParse(appUrl)) {
    console.error("digest: APP_URL is not a valid URL; not sending");
    return notConfiguredSender;
  }
  return createLineSender({ accessToken, appUrl });
}
