// Browser-side access to the LINE link. Linking itself is a page
// navigation to /api/line/link, not a fetch: the browser goes on to LINE.
import { apiFetch } from "@/lib/api/client";

/** Where the "連結 LINE" link points. */
export const LINE_LINK_PATH = "/api/line/link";

/** Removes the signed-in user's LINE link. */
export function unlinkLine(): Promise<void> {
  return apiFetch<void>("/api/me/line", { method: "DELETE" });
}
