// /api/reminders/[id]/disable: pause a reminder.
import { toReminderDto } from "@/features/reminders/server/dto";
import { disableReminder } from "@/features/reminders/server/lifecycle";
import { reminderIdFrom } from "@/features/reminders/server/route-params";
import type { ReminderResponse } from "@/features/reminders/types";
import { apiHandler } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { requireApiUser } from "@/lib/session";

type Context = RouteContext<"/api/reminders/[id]/disable">;

/** POST /api/reminders/[id]/disable. Takes no body. */
export const POST = apiHandler(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const id = await reminderIdFrom(context);

  const row = await disableReminder(user.id, id);

  const body: ReminderResponse = {
    item: toReminderDto(row, todayInTaipei(), user.leadDaysDefault),
  };
  return Response.json(body);
});
