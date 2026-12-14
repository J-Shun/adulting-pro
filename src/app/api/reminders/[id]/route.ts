// /api/reminders/[id]: read, edit or delete one of the user's reminders.
// Someone else's item answers exactly like a missing one (404), so the API
// never confirms that an id exists.
import { updateReminderSchema } from "@/features/reminders/schemas";
import { canUndo, latestLogOf } from "@/features/reminders/server/completion";
import {
  toReminderDto,
  toReminderLogDto,
} from "@/features/reminders/server/dto";
import { applyReminderPatch } from "@/features/reminders/server/edit";
import {
  changeReminder,
  deleteReminder,
  getReminder,
  updateReminderRow,
} from "@/features/reminders/server/queries";
import { reminderIdFrom } from "@/features/reminders/server/route-params";
import type {
  ReminderDetailResponse,
  ReminderResponse,
} from "@/features/reminders/types";
import { apiHandler, parseWith, readJson } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { requireApiUser } from "@/lib/session";

type Context = RouteContext<"/api/reminders/[id]">;

/** GET /api/reminders/[id]: the item and its latest completion. */
export const GET = apiHandler(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const id = await reminderIdFrom(context);

  const row = await getReminder(user.id, id);
  const latestLog = await latestLogOf(row);

  const body: ReminderDetailResponse = {
    item: toReminderDto(row, todayInTaipei(), user.leadDaysDefault),
    latestLog: latestLog && toReminderLogDto(latestLog),
    canUndo: canUndo(row, latestLog),
  };
  return Response.json(body);
});

/**
 * PATCH /api/reminders/[id]: any subset of the editable fields. Lifecycle
 * changes have their own actions (complete, disable, enable…).
 */
export const PATCH = apiHandler(async (request: Request, context: Context) => {
  const user = await requireApiUser();
  const id = await reminderIdFrom(context);
  const patch = parseWith(updateReminderSchema, await readJson(request));

  const row = await changeReminder(user.id, id, (current, tx) =>
    updateReminderRow(tx, current, applyReminderPatch(current, patch)),
  );

  const body: ReminderResponse = {
    item: toReminderDto(row, todayInTaipei(), user.leadDaysDefault),
  };
  return Response.json(body);
});

/** DELETE /api/reminders/[id]: 204, with its logs and digest nodes. */
export const DELETE = apiHandler(
  async (_request: Request, context: Context) => {
    const user = await requireApiUser();
    const id = await reminderIdFrom(context);

    await deleteReminder(user.id, id);

    return new Response(null, { status: 204 });
  },
);
