"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { Toaster } from "@/components/toaster";
import { FilterRequestProvider } from "@/features/reminders/filter-request";
import { endSession } from "@/lib/end-session";
import { createQueryClient } from "@/lib/query-client";

function createAppQueryClient(): QueryClient {
  const queryClient = createQueryClient(() => endSession(queryClient, "/auth"));
  return queryClient;
}

let browserQueryClient: QueryClient | undefined;

// On the server, every render gets its own client, so one user's data can
// never show up in another user's response. In the browser there is one for
// the life of the page; it sits outside React so a suspended first render
// does not throw it away.
function getQueryClient(): QueryClient {
  if (typeof window === "undefined") return createAppQueryClient();
  browserQueryClient ??= createAppQueryClient();
  return browserQueryClient;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      {/* Above the pages, so a toast survives moving to another one. */}
      <FilterRequestProvider>
        <Toaster>{children}</Toaster>
      </FilterRequestProvider>
    </QueryClientProvider>
  );
}
