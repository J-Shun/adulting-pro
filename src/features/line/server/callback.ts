// What /api/line/callback does between reading the request and redirecting:
// check the attempt, ask LINE who the user is, record the link. Returns a
// result code only; the tokens never leave this function (PRD 7.1).
import "server-only";

import { LineApiError } from "@/lib/line/errors";
import { lineLoginConfig, messagingAccessToken } from "@/lib/line/config";
import { exchangeCode, verifyIdToken } from "@/lib/line/login";
import { isFriend } from "@/lib/line/messaging";

import type { LineLinkResult } from "../link-result";
import type { LinkAttempt } from "./link-cookie";
import { saveLineLink } from "./links";

export interface CallbackInput {
  /** The signed-in user, from the session. */
  userId: string;
  /** From the cookie /api/line/link set; null when missing or expired. */
  attempt: LinkAttempt | null;
  /** LINE's query parameters. */
  params: URLSearchParams;
  /** The redirect_uri sent to LINE; the token request must repeat it. */
  redirectUri: string;
  now: Date;
}

export async function completeLineLink({
  userId,
  attempt,
  params,
  redirectUri,
  now,
}: CallbackInput): Promise<LineLinkResult> {
  // No cookie: more than 10 minutes passed, or LINE opened the callback in
  // another browser (for example LINE's own) than the one that started.
  if (!attempt) return "expired";
  // The attempt was started by someone else, or the state is not ours:
  // possibly a forged callback (CSRF). Link nothing.
  if (attempt.userId !== userId || params.get("state") !== attempt.state) {
    return "failed";
  }
  if (params.has("error")) {
    return params.get("error") === "access_denied" ? "cancelled" : "failed";
  }
  const code = params.get("code");
  if (!code) return "failed";

  const config = lineLoginConfig();
  const accessToken = messagingAccessToken();
  if (!config || !accessToken) return "unavailable";

  try {
    const idToken = await exchangeCode(config, {
      code,
      codeVerifier: attempt.codeVerifier,
      redirectUri,
    });
    const lineUserId = await verifyIdToken(config, {
      idToken,
      nonce: attempt.nonce,
    });
    // Asked once here; webhook events keep it current from now on. The
    // follow event of bot_prompt can arrive before this row exists, so
    // this check is what catches it.
    const friend = await isFriend(lineUserId, accessToken);
    return await saveLineLink({ userId, lineUserId, isFriend: friend, now });
  } catch (error) {
    if (error instanceof LineApiError) {
      // Endpoint, status and LINE's error code only: no token, no id.
      console.error(error.message);
      return "failed";
    }
    throw error;
  }
}
