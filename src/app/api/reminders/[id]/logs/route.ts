// /api/reminders/[id]/logs: the completion history of a reminder.
import { canUndo, listLogs } from "@/features/reminders/server/completion";
import { toReminderLogDto } from "@/features/reminders/server/dto";
import { getReminder } from "@/features/reminders/server/queries";
import { reminderIdFrom } from "@/features/reminders/server/route-params";
import type { ReminderLogsResponse } from "@/features/reminders/types";
import { apiHandler } from "@/lib/api/http";
import { requireApiUser } from "@/lib/session";

type Context = RouteContext<"/api/reminders/[id]/logs">;

/**
 * GET /api/reminders/[id]/logs: every completion, latest first, and whether
 * the latest can be undone.
 */
export const GET = apiHandler(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const id = await reminderIdFrom(context);

  const row = await getReminder(user.id, id);
  const logs = await listLogs(row);

  const body: ReminderLogsResponse = {
    logs: logs.map(toReminderLogDto),
    canUndo: canUndo(row, logs[0] ?? null),
  };
  return Response.json(body);
});
