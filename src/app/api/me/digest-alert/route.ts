// /api/me/digest-alert: whether to show the signed-in user that today's
// digest email could not be sent (UI spec 3.4).
import { hasFailedDigest } from "@/features/account/server/digest-alert";
import type { DigestAlertResponse } from "@/features/account/types";
import { apiHandler } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { requireApiUser } from "@/lib/session";

/** GET /api/me/digest-alert: the failed day, never the provider's error. */
export const GET = apiHandler(async () => {
  const user = await requireApiUser();

  const today = todayInTaipei();
  const body: DigestAlertResponse = {
    failedDigestDate: (await hasFailedDigest(user.id, today)) ? today : null,
  };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
});
