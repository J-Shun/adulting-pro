// Guards the /api/cron/* Route Handlers. Vercel Cron calls them with
// "Authorization: Bearer <CRON_SECRET>"; anything else gets a 401.
import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

import { ApiError } from "./http";

/**
 * Throws a 401 unless the request carries the cron secret. With no
 * CRON_SECRET set, every request is refused: a missing setting must never
 * leave the job open to anyone.
 */
export function requireCronSecret(request: Request): void {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header || !sameText(header, `Bearer ${secret}`)) {
    throw new ApiError("unauthorized", "未授權的排程請求");
  }
}

/**
 * Compares in constant time, so the response time does not reveal how much
 * of a guess was right. Hashing first gives both sides the same length,
 * which timingSafeEqual requires.
 */
function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}
