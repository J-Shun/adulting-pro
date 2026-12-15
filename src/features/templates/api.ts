// Browser-side access to /api/template-batches.
import { apiFetch } from "@/lib/api/client";

import type { CreateBatchInput, TemplateBatchResponse } from "./batch";

/** Creates the reminders of the checked templates; the same ones on a repeat. */
export function createTemplateBatch(
  input: CreateBatchInput,
): Promise<TemplateBatchResponse> {
  return apiFetch<TemplateBatchResponse>("/api/template-batches", {
    method: "POST",
    body: input,
  });
}
