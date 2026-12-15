// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { mockApi } from "@/test/msw/server";

import { settingsQuery } from "./api";
import type { SettingsResponse } from "./types";
import { useLeadDaysDefault } from "./use-lead-days-default";

// No handlers: any request fails the test, which checks it never fetches.
mockApi();

const SETTINGS: SettingsResponse = {
  name: "王小明",
  email: "me@example.com",
  leadDaysDefault: 30,
  emailPaused: false,
  lastDigest: null,
};

function renderWith(queryClient: QueryClient) {
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }
  return renderHook(() => useLeadDaysDefault(7), { wrapper });
}

describe("useLeadDaysDefault", () => {
  it("uses the server's value until the settings have been loaded, without loading them", () => {
    const { result } = renderWith(new QueryClient());

    expect(result.current).toBe(7);
  });

  it("uses the cached settings once /settings has loaded or changed them", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(settingsQuery.queryKey, SETTINGS);
    const { result } = renderWith(queryClient);

    expect(result.current).toBe(30);

    act(() => {
      queryClient.setQueryData(settingsQuery.queryKey, {
        ...SETTINGS,
        leadDaysDefault: 0,
      });
    });

    await waitFor(() => expect(result.current).toBe(0));
  });
});
