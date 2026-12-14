// TanStack Query configuration. The cache holds personal data, so it lives in
// memory only: never add a persister (localStorage, IndexedDB) here.
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { ApiClientError, isRetryable } from "./api/client";

const MAX_RETRIES = 2;

/**
 * `onSignedOut` runs when any request answers 401: the session expired, or
 * the user signed out in another tab.
 */
export function createQueryClient(onSignedOut: () => void): QueryClient {
  const checkSession = (error: Error) => {
    if (error instanceof ApiClientError && error.code === "unauthorized") {
      onSignedOut();
    }
  };

  return new QueryClient({
    queryCache: new QueryCache({ onError: checkSession }),
    mutationCache: new MutationCache({ onError: checkSession }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // The default mode pauses requests while offline, which looks like
        // loading forever. "always" lets them fail, so the error shows.
        networkMode: "always",
        retry: (failures, error) =>
          failures < MAX_RETRIES && isRetryable(error),
      },
      mutations: { networkMode: "always" },
    },
  });
}
