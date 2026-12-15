// /api/me/settings: the signed-in user's notification settings (UI spec 4.6).
import { updateSettingsSchema } from "@/features/account/schemas";
import {
  getSettings,
  updateSettings,
} from "@/features/account/server/settings";
import { apiHandler, parseWith, readJson } from "@/lib/api/http";
import { requireApiUser } from "@/lib/session";

// Personal data: no browser or shared cache may keep it.
const NO_STORE = { "Cache-Control": "no-store" };

/** GET /api/me/settings: email, defaults and the latest digest's status. */
export const GET = apiHandler(async () => {
  const user = await requireApiUser();

  return Response.json(await getSettings(user.id), { headers: NO_STORE });
});

/** PATCH /api/me/settings: the default lead days, pausing all email, or both. */
export const PATCH = apiHandler(async (request: Request) => {
  const user = await requireApiUser();
  const patch = parseWith(updateSettingsSchema, await readJson(request));

  return Response.json(await updateSettings(user.id, patch), {
    headers: NO_STORE,
  });
});
