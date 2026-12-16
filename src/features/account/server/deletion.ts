import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { user, verification } from "@/db/schema";
import { ApiError } from "@/lib/api/http";

/**
 * How long the user has, from pressing "確認刪除", to sign in with Google
 * again and have the account deleted (PRD 11, US-03-AC1).
 */
export const REAUTH_WINDOW_MS = 5 * 60 * 1000;

// The intent lives in Better Auth's verification table, which has no user
// FK, so it is keyed by user id and deleted with the account by hand.
const intentKey = (userId: string) => `account-deletion:${userId}`;

/**
 * Records that the user confirmed the deletion dialog. Kept on the server,
 * not in the browser, because the Google sign-in in between reloads the
 * page. Pressing the button again starts the 5 minutes over.
 */
export async function startAccountDeletion(
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  const identifier = intentKey(userId);
  await db.transaction(async (tx) => {
    await tx
      .delete(verification)
      .where(eq(verification.identifier, identifier));
    await tx.insert(verification).values({
      identifier,
      value: userId,
      createdAt: now,
      expiresAt: new Date(now.getTime() + REAUTH_WINDOW_MS),
    });
  });
}

export const REAUTH_FAILED_MESSAGE =
  "沒有在 5 分鐘內完成重新驗證，帳號沒有刪除";

/**
 * Deletes the account and, through ON DELETE CASCADE, every row the user
 * owns (PRD 11). Allowed only when the user confirmed the dialog less than
 * 5 minutes ago and has signed in again since: `signedInAt` is when the
 * current session was created. A session from before the confirmation, an
 * expired confirmation, or a different Google account (whose user has no
 * confirmation) gets a 403 and nothing is deleted.
 */
export async function deleteAccount({
  userId,
  signedInAt,
  now = new Date(),
}: {
  userId: string;
  signedInAt: Date;
  now?: Date;
}): Promise<void> {
  const [intent] = await db
    .select({
      createdAt: verification.createdAt,
      expiresAt: verification.expiresAt,
    })
    .from(verification)
    .where(eq(verification.identifier, intentKey(userId)));

  const reauthenticated =
    intent !== undefined &&
    now < intent.expiresAt &&
    signedInAt >= intent.createdAt;
  if (!reauthenticated) {
    throw new ApiError("forbidden", REAUTH_FAILED_MESSAGE);
  }

  // Committed on its own, before the deletion: a digest run already in
  // progress re-checks the status right before sending, and from here on
  // holds this user's email (US-03-AC3).
  await db.update(user).set({ status: "deleting" }).where(eq(user.id, userId));

  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(verification)
        .where(eq(verification.identifier, intentKey(userId)));
      // Cascades to session, account, reminders, completion logs, digests,
      // digest nodes and Starter Pack batches.
      await tx.delete(user).where(eq(user.id, userId));
    });
  } catch (error) {
    // Nothing was deleted: give the account back, so the digest resumes and
    // the user can try again. If even this fails the account stays
    // "deleting", and deleting again still works.
    await db
      .update(user)
      .set({ status: "active" })
      .where(eq(user.id, userId))
      .catch(() => undefined);
    throw error;
  }
}
