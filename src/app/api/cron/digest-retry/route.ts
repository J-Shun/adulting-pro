// /api/cron/digest-retry: the retry job, called by Vercel Cron at 03:00 UTC
// (11:00 in Taiwan, see vercel.json). Sends today's digests the morning job
// could not; those it still cannot send are marked failed. Safe to call
// again, and safe to overlap with /api/cron/digest.
import { requireCronSecret } from "@/lib/api/cron";
import { apiHandler } from "@/lib/api/http";
import { runDigestRetry } from "@/lib/digest/run";
import { getDigestSender } from "@/lib/digest/resend-sender";

/**
 * GET /api/cron/digest-retry: retries today's pending digests. The body
 * holds counts only, never anyone's data.
 */
export const GET = apiHandler(async (request: Request) => {
  requireCronSecret(request);
  const result = await runDigestRetry({ sender: getDigestSender() });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
});
