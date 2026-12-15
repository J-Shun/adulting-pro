import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { user } from "@/db/schema";

/**
 * Notes that the welcome dialog has been shown, so it never shows again
 * (PRD 6.0). Only the first time counts: calling it again changes nothing.
 */
export async function markWelcomeSeen(userId: string): Promise<void> {
  await db
    .update(user)
    .set({ welcomeSeenAt: new Date() })
    .where(and(eq(user.id, userId), isNull(user.welcomeSeenAt)));
}
