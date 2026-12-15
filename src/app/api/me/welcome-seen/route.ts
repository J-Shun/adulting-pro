// /api/me/welcome-seen: the welcome dialog has been shown.
import { markWelcomeSeen } from "@/features/account/server/welcome";
import { apiHandler } from "@/lib/api/http";
import { requireApiUser } from "@/lib/session";

/** POST /api/me/welcome-seen: 204. Takes no body; repeating it is harmless. */
export const POST = apiHandler(async () => {
  const user = await requireApiUser();

  await markWelcomeSeen(user.id);

  return new Response(null, { status: 204 });
});
