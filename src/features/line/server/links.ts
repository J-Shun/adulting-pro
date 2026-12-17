// line_links reads and writes. Every function takes the user id from the
// session (or, for webhook events, looks the row up by LINE user id).
import "server-only";

import { and, eq, lt } from "drizzle-orm";

import { db } from "@/db";
import { lineLinks } from "@/db/schema";
import type { FriendEvent } from "@/lib/line/webhook";

/**
 * Links `lineUserId` to the user, replacing a LINE account linked before.
 * "taken" when that LINE account is already linked to another user: one
 * LINE account, one user (PRD 7.1). Only the id, the time and the friend
 * state are stored.
 */
export async function saveLineLink(input: {
  userId: string;
  lineUserId: string;
  isFriend: boolean;
  now: Date;
}): Promise<"linked" | "taken"> {
  const { userId, lineUserId, isFriend, now } = input;
  const values = {
    lineUserId,
    isFriend,
    friendStatusAt: now,
    linkedAt: now,
  };
  try {
    await db
      .insert(lineLinks)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: lineLinks.userId, set: values });
    return "linked";
  } catch (error) {
    if (isConstraint(error, "line_links_line_user_id_unique")) return "taken";
    throw error;
  }
}

/** Removes the user's link. Nothing else changes; a missing link is fine. */
export async function deleteLineLink(userId: string): Promise<void> {
  await db.delete(lineLinks).where(eq(lineLinks.userId, userId));
}

function isConstraint(error: unknown, constraint: string): boolean {
  const cause = (error as { cause?: { constraint?: unknown } } | null)?.cause;
  return cause?.constraint === constraint;
}

/**
 * Applies a follow or unfollow event to the linked user, if any (PRD 7.2).
 * An event not newer than the recorded state is ignored, so a late or
 * redelivered event never undoes a newer one. An event for a LINE account
 * linked to no one is dropped, not stored.
 */
export async function applyFriendEvent(event: FriendEvent): Promise<void> {
  await db
    .update(lineLinks)
    .set({ isFriend: event.isFriend, friendStatusAt: event.at })
    .where(
      and(
        eq(lineLinks.lineUserId, event.lineUserId),
        lt(lineLinks.friendStatusAt, event.at),
      ),
    );
}
