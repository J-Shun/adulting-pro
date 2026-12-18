// Messaging API calls: checking friendship when a LINE account is linked,
// and pushing a message to one user.
import "server-only";

import { lineHosts } from "./config";
import { errorDetail, LineApiError, lineFetch } from "./errors";

/**
 * Whether the LINE user follows the Official Account. The profile API
 * answers only for friends; 404 means not a friend, or blocked (PRD 7.2).
 * The profile itself (name, picture) is read by no one and kept nowhere.
 */
export async function isFriend(
  lineUserId: string,
  accessToken: string,
): Promise<boolean> {
  const response = await lineFetch(
    "profile",
    new URL(
      `/v2/bot/profile/${encodeURIComponent(lineUserId)}`,
      lineHosts().api,
    ).href,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (response.status === 404) return false;
  if (!response.ok) {
    throw new LineApiError(
      "profile",
      response.status,
      await errorDetail(response),
    );
  }
  return true;
}

/**
 * Pushes one message to a user and returns LINE's id for it (null if LINE
 * gave none). Throws a LineApiError when LINE did not accept it.
 *
 * LINE remembers `retryKey` (a UUID) for 24 hours and answers 409 when a
 * request with the same key was already accepted: the message went out, so
 * that counts as success, and LINE gives the id of that earlier message.
 *
 * A user who blocked the Official Account gets nothing, yet LINE answers
 * 200: callers check line_links.is_friend first (PRD 7.2).
 */
export async function pushMessage({
  to,
  message,
  retryKey,
  accessToken,
}: {
  to: string;
  message: object;
  retryKey: string;
  accessToken: string;
}): Promise<string | null> {
  const response = await lineFetch(
    "push",
    new URL("/v2/bot/message/push", lineHosts().api).href,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Line-Retry-Key": retryKey,
      },
      body: JSON.stringify({ to, messages: [message] }),
    },
  );
  if (!response.ok && response.status !== 409) {
    throw new LineApiError(
      "push",
      response.status,
      await errorDetail(response),
    );
  }
  return sentMessageId(response);
}

/**
 * The id in an accepted push's answer. An answer that cannot be read is
 * not a failure: the message was already accepted.
 */
async function sentMessageId(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as {
      sentMessages?: { id?: unknown }[];
    };
    const id = body.sentMessages?.[0]?.id;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}
