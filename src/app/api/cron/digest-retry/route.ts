// /api/cron/digest-retry: the retry job, called by Vercel Cron at 03:00 UTC
// (11:00 in Taiwan, see vercel.json). Sends today's digests the morning job
// could not; those it still cannot send, or has no time left for, are
// marked failed. Safe to call again, and safe to overlap with
// /api/cron/digest.
import { requireCronSecret } from "@/lib/api/cron";
import { apiHandler } from "@/lib/api/http";
import { getDigestSender } from "@/lib/digest/line-sender";
import { deadlineAfter, runDigestRetry } from "@/lib/digest/run";

/**
 * Seconds Vercel lets this function run before stopping it: 300 is both the
 * default and the most Hobby allows. Digests the job has no time for are
 * marked failed, never left pending.
 */
export const maxDuration = 300;

/**
 * GET /api/cron/digest-retry: retries today's pending digests. The body
 * holds counts only, never anyone's data.
 */
export const GET = apiHandler(async (request: Request) => {
  const deadline = deadlineAfter(maxDuration);
  requireCronSecret(request);
  const result = await runDigestRetry({ sender: getDigestSender(), deadline });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
});
