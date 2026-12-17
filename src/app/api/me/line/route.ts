// /api/me/line: the signed-in user's LINE link (UI spec 4.6).
import { deleteLineLink } from "@/features/line/server/links";
import { apiHandler } from "@/lib/api/http";
import { requireApiUser } from "@/lib/session";

/**
 * DELETE /api/me/line: 204, the link is gone and no digest is created for
 * the user any more (US-27-AC1). Messages already in LINE stay there.
 */
export const DELETE = apiHandler(async () => {
  const user = await requireApiUser();

  await deleteLineLink(user.id);

  return new Response(null, { status: 204 });
});
