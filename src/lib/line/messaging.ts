// Messaging API calls of the link flow. Pushing the digest comes in a later
// change; it will live here too.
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
  // Read the body so the connection is released; nothing in it is used.
  await response.body?.cancel();
  return true;
}
