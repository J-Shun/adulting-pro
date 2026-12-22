// /api/cron/digest: the daily digest job, called by Vercel Cron at 00:00 UTC
// (08:00 in Taiwan, see vercel.json). Safe to call again the same day.
import { requireCronSecret } from "@/lib/api/cron";
import { apiHandler } from "@/lib/api/http";
import { getDigestSender } from "@/lib/digest/line-sender";
import { deadlineAfter, runDigest } from "@/lib/digest/run";

/**
 * Seconds Vercel lets this function run before stopping it: 300 is both the
 * default and the most Hobby allows. The job stops starting sends in time,
 * leaving the rest for /api/cron/digest-retry.
 */
export const maxDuration = 300;

/**
 * GET /api/cron/digest: records and sends today's digests. The body holds
 * counts only, never anyone's data.
 */
export const GET = apiHandler(async (request: Request) => {
  const deadline = deadlineAfter(maxDuration);
  requireCronSecret(request);
  const result = await runDigest({ sender: getDigestSender(), deadline });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
});
