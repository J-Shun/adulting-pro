// /api/reminders/[id]/enable: re-enable a disabled reminder, or reopen a
// completed one-time one.
import { enableReminderSchema } from "@/features/reminders/schemas";
import { toReminderDto } from "@/features/reminders/server/dto";
import { enableReminder } from "@/features/reminders/server/lifecycle";
import { reminderIdFrom } from "@/features/reminders/server/route-params";
import type { ReminderResponse } from "@/features/reminders/types";
import { apiHandler, parseWith, readJson } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { requireApiUser } from "@/lib/session";

type Context = RouteContext<"/api/reminders/[id]/enable">;

/** POST /api/reminders/[id]/enable with the confirmed `nextDueDate`. */
export const POST = apiHandler(async (request: Request, context: Context) => {
  const user = await requireApiUser();
  const id = await reminderIdFrom(context);
  const { nextDueDate } = parseWith(
    enableReminderSchema,
    await readJson(request),
  );

  const row = await enableReminder(user.id, id, nextDueDate);

  const body: ReminderResponse = {
    item: toReminderDto(row, todayInTaipei(), user.leadDaysDefault),
  };
  return Response.json(body);
});
