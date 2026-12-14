// /api/template-batches: create reminders from the checked templates.
import { toReminderDto } from "@/features/reminders/server/dto";
import {
  createBatchSchema,
  type TemplateBatchResponse,
} from "@/features/templates/batch";
import { createTemplateBatch } from "@/features/templates/server/batches";
import { apiHandler, parseWith, readJson } from "@/lib/api/http";
import { todayInTaipei } from "@/lib/date";
import { requireApiUser } from "@/lib/session";

/**
 * POST /api/template-batches: 201 with the created reminders, or 200 with
 * the same ones when the request is a repeat.
 */
export const POST = apiHandler(async (request: Request) => {
  const user = await requireApiUser();
  const batch = parseWith(createBatchSchema, await readJson(request));

  const today = todayInTaipei();
  const { created, items } = await createTemplateBatch(user.id, batch, today);

  const body: TemplateBatchResponse = {
    items: items.map((item) =>
      toReminderDto(item, today, user.leadDaysDefault),
    ),
  };
  return Response.json(body, { status: created ? 201 : 200 });
});
