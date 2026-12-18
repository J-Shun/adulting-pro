// The Messaging API webhook: signature check and the two events the app
// uses (PRD 7.2). Every other event type is ignored.
import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { z } from "zod";

/**
 * Whether `signature` (the X-Line-Signature header) is the base64
 * HMAC-SHA256 of the raw body with the channel secret. Checked on the
 * exact bytes LINE sent, before the body is parsed.
 */
export function isValidSignature(
  rawBody: string,
  signature: string | null,
  channelSecret: string,
): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", channelSecret)
    .update(rawBody, "utf8")
    .digest();
  const given = Buffer.from(signature, "base64");
  // timingSafeEqual needs equal lengths; a length mismatch is a mismatch.
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** A friend-state change: follow (added or unblocked) or unfollow (blocked). */
export interface FriendEvent {
  lineUserId: string;
  isFriend: boolean;
  /** When it happened on LINE's side. */
  at: Date;
}

// Only what is read; anything else in the body passes through untouched.
const eventSchema = z.object({
  type: z.string(),
  timestamp: z.number().int().nonnegative(),
  source: z.object({ type: z.string(), userId: z.string().min(1) }).optional(),
});

const bodySchema = z.object({ events: z.array(z.unknown()) });

/**
 * The follow and unfollow events of a webhook body, in the order sent.
 * Events of other types, from groups or rooms, or of an unknown shape are
 * left out; a body that is not a webhook body gives no events.
 */
export function friendEventsOf(body: unknown): FriendEvent[] {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return [];

  const events: FriendEvent[] = [];
  for (const raw of parsed.data.events) {
    const event = eventSchema.safeParse(raw);
    if (!event.success) continue;
    const { type, timestamp, source } = event.data;
    if (type !== "follow" && type !== "unfollow") continue;
    if (source?.type !== "user") continue;
    events.push({
      lineUserId: source.userId,
      isFriend: type === "follow",
      at: new Date(timestamp),
    });
  }
  return events;
}
