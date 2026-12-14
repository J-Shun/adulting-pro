// /api/reminders/[id]/undo: take back the latest completion.
import { undoCompletionSchema } from "@/features/reminders/schemas";
import { undoCompletion } from "@/features/reminders/server/completion";
import { toReminderDto } from "@/features/reminders/server/dto";
import { reminderIdFrom } from "@/features/reminders/server/route-params";
import type { ReminderResponse } from "@/features/reminders/types";
import { apiHandler, parseWith, readJson } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { requireApiUser } from "@/lib/session";

type Context = RouteContext<"/api/reminders/[id]/undo">;

/** POST /api/reminders/[id]/undo with the `logId` to undo. */
export const POST = apiHandler(async (request: Request, context: Context) => {
  const user = await requireApiUser();
  const id = await reminderIdFrom(context);
  const { logId } = parseWith(undoCompletionSchema, await readJson(request));

  const row = await undoCompletion(user.id, id, logId);

  const body: ReminderResponse = {
    item: toReminderDto(row, todayInTaipei(), user.leadDaysDefault),
  };
  return Response.json(body);
});
