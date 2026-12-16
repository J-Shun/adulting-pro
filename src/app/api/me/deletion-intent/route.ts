// /api/me/deletion-intent: the user confirmed the account deletion dialog.
import { startAccountDeletion } from "@/features/account/server/deletion";
import { apiHandler } from "@/lib/api/http";
import { requireApiUser } from "@/lib/session";

/**
 * POST /api/me/deletion-intent: 204. Opens the 5 minutes in which signing
 * in with Google again lets DELETE /api/me delete the account. Takes no
 * body; sending it again starts the 5 minutes over.
 */
export const POST = apiHandler(async () => {
  const user = await requireApiUser();

  await startAccountDeletion(user.id);

  return new Response(null, { status: 204 });
});
