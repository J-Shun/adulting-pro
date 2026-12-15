// Browser-side access to /api/me: the signed-in user's own account.
import { queryOptions } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";

import type { UpdateSettingsInput } from "./schemas";
import type { DigestAlertResponse, SettingsResponse } from "./types";

export const accountKeys = {
  all: ["me"] as const,
  digestAlert: () => [...accountKeys.all, "digest-alert"] as const,
  settings: () => [...accountKeys.all, "settings"] as const,
  /** The mutation key of every settings change. */
  settingsChanges: () => [...accountKeys.all, "settings", "change"] as const,
};

/** Whether today's digest email could not be sent (UI spec 3.4). */
export const digestAlertQuery = queryOptions({
  queryKey: accountKeys.digestAlert(),
  queryFn: ({ signal }) =>
    apiFetch<DigestAlertResponse>("/api/me/digest-alert", { signal }),
});

/**
 * The notification settings (UI spec 4.6). Kept while the tab lives, not
 * the default 5 minutes: once the settings page has loaded them, they are
 * the newest values this tab knows, and the dashboard reads the default
 * lead days from here (useLeadDaysDefault). endSession() still clears them.
 */
export const settingsQuery = queryOptions({
  queryKey: accountKeys.settings(),
  queryFn: ({ signal }) =>
    apiFetch<SettingsResponse>("/api/me/settings", { signal }),
  gcTime: Infinity,
});

/** Changes the default lead days, pausing all email, or both. */
export function updateSettings(
  input: UpdateSettingsInput,
): Promise<SettingsResponse> {
  return apiFetch<SettingsResponse>("/api/me/settings", {
    method: "PATCH",
    body: input,
  });
}

/** Records that the welcome dialog has been shown, so it never shows again. */
export function markWelcomeSeen(): Promise<void> {
  return apiFetch<void>("/api/me/welcome-seen", { method: "POST" });
}
