// /api/reminders/[id]/complete: mark a reminder as done.
import { completeReminderSchemaFor } from "@/features/reminders/schemas";
import { completeReminder } from "@/features/reminders/server/completion";
import {
  toReminderDto,
  toReminderLogDto,
} from "@/features/reminders/server/dto";
import { reminderIdFrom } from "@/features/reminders/server/route-params";
import type { CompleteReminderResponse } from "@/features/reminders/types";
import { apiHandler, parseWith, readJson } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { requireApiUser } from "@/lib/session";

type Context = RouteContext<"/api/reminders/[id]/complete">;

/**
 * POST /api/reminders/[id]/complete: today by default (no body needed), or
 * on a past `completedOn`. Send `expectedDueDate` to guard against double
 * submits, and `nextDueDate` to replace a next due date that has passed as
 * well. Returns the moved-on item and the new log.
 */
export const POST = apiHandler(async (request: Request, context: Context) => {
  const user = await requireApiUser();
  const id = await reminderIdFrom(context);
  // Read once, so validation and the returned status agree on "today" even
  // when the request runs across midnight.
  const today = todayInTaipei();
  const completion = parseWith(
    completeReminderSchemaFor(today),
    await readJson(request),
  );

  const { item, log } = await completeReminder(user.id, id, completion, today);

  const body: CompleteReminderResponse = {
    item: toReminderDto(item, today, user.leadDaysDefault),
    log: toReminderLogDto(log),
  };
  return Response.json(body);
});
