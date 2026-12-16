// /api/me: the signed-in user's account itself.
import { deleteAccount } from "@/features/account/server/deletion";
import { apiHandler } from "@/lib/api/http";
import { clearSessionCookie, requireApiSignIn } from "@/lib/session";

/**
 * DELETE /api/me: 204, the account and all its data are gone and the
 * session cookie is expired. 403 when the user has not signed in with
 * Google again within 5 minutes of POST /api/me/deletion-intent (PRD 11).
 */
export const DELETE = apiHandler(async () => {
  const { user, signedInAt } = await requireApiSignIn();

  await deleteAccount({ userId: user.id, signedInAt });
  await clearSessionCookie();

  return new Response(null, { status: 204 });
});
