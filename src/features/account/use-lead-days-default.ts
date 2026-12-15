import { useQuery } from "@tanstack/react-query";

import { settingsQuery } from "./api";

/**
 * N for items without their own lead days. The page passes the value it
 * read on the server; once the settings page has loaded or changed the
 * settings, the cached value wins. Next.js keeps a visited page mounted
 * and hidden, so the dashboard's own value may be older than a change made
 * on /settings since. Never fetches: the dashboard does not need the rest
 * of the settings.
 */
export function useLeadDaysDefault(fromServer: number): number {
  const { data } = useQuery({
    ...settingsQuery,
    enabled: false,
    select: (settings) => settings.leadDaysDefault,
  });
  return data ?? fromServer;
}
