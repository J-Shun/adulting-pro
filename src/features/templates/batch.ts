// POST /api/template-batches, shared by the Route Handler and the client.
import { z } from "zod";

import type { ReminderDto } from "@/features/reminders/types";

import { findTemplate } from "./templates";

/**
 * Only template ids: the server fills in the rest, so a request cannot
 * change what a note says its official source is. `batchId` is the
 * idempotency key. Make one when the confirmation screen opens and keep it
 * for every attempt, even if the selection changes after a failure: the
 * failed attempt may have gone through.
 */
export const createBatchSchema = z.strictObject({
  batchId: z.uuid(),
  templateIds: z
    .array(
      z.string().refine((id) => findTemplate(id) !== undefined, {
        error: "找不到這個模板，請重新整理頁面",
      }),
    )
    .min(1, { error: "請至少勾選一個模板" })
    .refine((ids) => new Set(ids).size === ids.length, {
      error: "同一個模板一次只能建立一筆",
    }),
});

export type CreateBatchInput = z.input<typeof createBatchSchema>;

/**
 * The reminders of the batch, in the order their templates were sent. For a
 * repeated request, the ones deleted since are missing.
 */
export interface TemplateBatchResponse {
  items: ReminderDto[];
}
