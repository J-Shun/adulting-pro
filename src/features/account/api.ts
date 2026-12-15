// Browser-side access to /api/me: the signed-in user's own account.
import { apiFetch } from "@/lib/api/client";

/** Records that the welcome dialog has been shown, so it never shows again. */
export function markWelcomeSeen(): Promise<void> {
  return apiFetch<void>("/api/me/welcome-seen", { method: "POST" });
}
