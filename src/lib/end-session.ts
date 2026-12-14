import type { QueryClient } from "@tanstack/react-query";

import { hardNavigate } from "./hard-navigate";

/**
 * Removes the user's data from this tab and leaves for `path`. Used on
 * sign-out, and when the API says the session is gone (US-02).
 *
 * Clearing the query cache is not enough. Next.js keeps the last few pages
 * mounted but hidden (React <Activity>), so a router.push() would leave their
 * DOM and any half-written form in memory. Loading a new document drops all
 * of it.
 */
export function endSession(queryClient: QueryClient, path: string): void {
  queryClient.clear();

  // The browser may freeze this page and bring it back, memory included, on
  // "Back" (bfcache). If that happens, reload: the server then redirects to
  // the sign-in page.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) window.location.reload();
  });

  hardNavigate(path);
}
