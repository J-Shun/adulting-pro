// /api/cron/digest: the daily digest job, called by Vercel Cron at 00:00 UTC
// (08:00 in Taiwan, see vercel.json). Safe to call again the same day.
import { requireCronSecret } from "@/lib/api/cron";
import { apiHandler } from "@/lib/api/http";
import { runDigest } from "@/lib/digest/run";
import { getDigestSender } from "@/lib/digest/resend-sender";

/**
 * GET /api/cron/digest: records and sends today's digests. The body holds
 * counts only, never anyone's data.
 */
export const GET = apiHandler(async (request: Request) => {
  requireCronSecret(request);
  const result = await runDigest({ sender: getDigestSender() });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
});
