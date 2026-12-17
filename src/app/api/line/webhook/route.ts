// POST /api/line/webhook: LINE's events for the Official Account (PRD 7.2).
// Only follow and unfollow are used, to know whether a digest can reach the
// user. The signature is checked on the raw body before anything is read.
import { applyFriendEvent } from "@/features/line/server/links";
import { apiHandler, ApiError } from "@/lib/api/http";
import { messagingChannelSecret } from "@/lib/line/config";
import { friendEventsOf, isValidSignature } from "@/lib/line/webhook";

export const POST = apiHandler(async (request: Request) => {
  const rawBody = await request.text();
  const secret = messagingChannelSecret();
  // Without a secret nothing can be checked, so nothing is accepted.
  if (
    !secret ||
    !isValidSignature(rawBody, request.headers.get("x-line-signature"), secret)
  ) {
    throw new ApiError("unauthorized", "簽章不符");
  }

  // Signed by LINE, so the body is LINE's; anything unexpected is skipped.
  let body: unknown = null;
  try {
    body = JSON.parse(rawBody);
  } catch {
    // Not JSON: no events.
  }
  // In order: of two events for one user in a body, the later one wins.
  for (const event of friendEventsOf(body)) {
    await applyFriendEvent(event);
  }

  // LINE expects a quick 200, also for events that changed nothing.
  return new Response(null, { status: 200 });
});
