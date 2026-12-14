// /api/reminders: list the signed-in user's reminders, or create one.
import {
  createReminderSchema,
  listRemindersQuerySchema,
} from "@/features/reminders/schemas";
import { toReminderDto } from "@/features/reminders/server/dto";
import {
  createReminder,
  listReminders,
} from "@/features/reminders/server/queries";
import type {
  ListRemindersResponse,
  ReminderResponse,
} from "@/features/reminders/types";
import { apiHandler, parseWith, readJson } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { requireApiUser } from "@/lib/session";

/** GET /api/reminders?lifecycle=active|completed|disabled */
export const GET = apiHandler(async (request: Request) => {
  const user = await requireApiUser();
  const query = parseWith(
    listRemindersQuerySchema,
    Object.fromEntries(new URL(request.url).searchParams),
  );

  const rows = await listReminders(user.id, query.lifecycle);

  const today = todayInTaipei();
  const body: ListRemindersResponse = {
    items: rows.map((row) => toReminderDto(row, today, user.leadDaysDefault)),
  };
  return Response.json(body);
});

/** POST /api/reminders: 201 with the created item. */
export const POST = apiHandler(async (request: Request) => {
  const user = await requireApiUser();
  const values = parseWith(createReminderSchema, await readJson(request));

  const row = await createReminder(user.id, values);

  const body: ReminderResponse = {
    item: toReminderDto(row, todayInTaipei(), user.leadDaysDefault),
  };
  return Response.json(body, { status: 201 });
});
