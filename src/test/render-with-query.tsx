import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";

import { createQueryClient } from "@/lib/query-client";

/**
 * Renders with the app's query configuration and a fresh cache, except that
 * failed requests are not retried, so error states show at once.
 */
export function renderWithQuery(ui: ReactNode) {
  const queryClient = createQueryClient(() => {});
  const { queries, ...rest } = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    ...rest,
    queries: { ...queries, retry: false },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
    ),
  };
}
