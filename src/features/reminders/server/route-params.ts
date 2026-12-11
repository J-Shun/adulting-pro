import "server-only";

import { notFound } from "@/lib/api/http";

import { reminderIdSchema } from "../schemas";

/**
 * The reminder id from a /api/reminders/[id]/… URL. A malformed id gets the
 * same 404 as a missing item: it cannot name anything, and Postgres would
 * reject it as a uuid anyway.
 */
export async function reminderIdFrom(context: {
  params: Promise<{ id: string }>;
}): Promise<string> {
  const { id } = await context.params;
  const result = reminderIdSchema.safeParse(id);
  if (!result.success) throw notFound();
  return result.data;
}
