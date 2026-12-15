// Browser-side access to /api/me: the signed-in user's own account.
import { queryOptions } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";

import type { DigestAlertResponse } from "./types";

export const accountKeys = {
  all: ["me"] as const,
  digestAlert: () => [...accountKeys.all, "digest-alert"] as const,
};

/** Whether today's digest email could not be sent (UI spec 3.4). */
export const digestAlertQuery = queryOptions({
  queryKey: accountKeys.digestAlert(),
  queryFn: ({ signal }) =>
    apiFetch<DigestAlertResponse>("/api/me/digest-alert", { signal }),
});

/** Records that the welcome dialog has been shown, so it never shows again. */
export function markWelcomeSeen(): Promise<void> {
  return apiFetch<void>("/api/me/welcome-seen", { method: "POST" });
}
