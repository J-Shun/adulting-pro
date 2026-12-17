import "server-only";

import { desc, eq } from "drizzle-orm";

import { db } from "@/db";
import { digests, lineLinks, user } from "@/db/schema";
import { ApiError } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { addFriendUrl } from "@/lib/line/config";

import type { SettingsPatch } from "../schemas";
import type { SettingsResponse } from "../types";

/**
 * The user's settings, read from the database rather than the session, so a
 * change shows on the very next read.
 */
export async function getSettings(userId: string): Promise<SettingsResponse> {
  const [row] = await db
    .select({
      name: user.name,
      email: user.email,
      digestPaused: user.digestPaused,
    })
    .from(user)
    .where(eq(user.id, userId));
  // The session was valid a moment ago; the account was just deleted.
  if (!row) throw new ApiError("unauthorized", "請先登入");

  return {
    ...row,
    line: await lineStatusOf(userId),
    addFriendUrl: addFriendUrl(),
    lastDigest: await lastDigestOf(userId),
  };
}

/** Linked or not, and whether a digest can reach it. */
async function lineStatusOf(userId: string): Promise<SettingsResponse["line"]> {
  const [link] = await db
    .select({ isFriend: lineLinks.isFriend, linkedAt: lineLinks.linkedAt })
    .from(lineLinks)
    .where(eq(lineLinks.userId, userId));
  if (!link) return { status: "unlinked" };
  return {
    status: link.isFriend ? "linked" : "not_friend",
    linkedOn: todayInTaipei(link.linkedAt),
  };
}

/**
 * The digest with the latest day, whatever its status. Days with nothing to
 * remind have no digest row, so this is the last day an email was due.
 * Never the provider's error.
 */
async function lastDigestOf(
  userId: string,
): Promise<SettingsResponse["lastDigest"]> {
  const [row] = await db
    .select({ date: digests.digestDate, status: digests.status })
    .from(digests)
    .where(eq(digests.userId, userId))
    .orderBy(desc(digests.digestDate))
    .limit(1);
  return row ?? null;
}

/** Changes only the signed-in user's own row. */
export async function updateSettings(
  userId: string,
  patch: SettingsPatch,
): Promise<SettingsResponse> {
  await db.update(user).set(patch).where(eq(user.id, userId));
  return getSettings(userId);
}
