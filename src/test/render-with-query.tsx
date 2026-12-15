import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";

import { Toaster } from "@/components/toaster";
import { FilterRequestProvider } from "@/features/reminders/filter-request";
import { createQueryClient } from "@/lib/query-client";

/**
 * Renders with what the signed-in layout provides (toasts, dashboard filter
 * requests, the app's query configuration) and a fresh cache, except that
 * failed requests are not retried, so error states show at once. The
 * providers wrap `rerender` too.
 */
export function renderWithQuery(ui: ReactNode) {
  const queryClient = createQueryClient(() => {});
  const { queries, ...rest } = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    ...rest,
    queries: { ...queries, retry: false },
  });
  function Providers({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <FilterRequestProvider>
          <Toaster>{children}</Toaster>
        </FilterRequestProvider>
      </QueryClientProvider>
    );
  }
  return { queryClient, ...render(ui, { wrapper: Providers }) };
}
