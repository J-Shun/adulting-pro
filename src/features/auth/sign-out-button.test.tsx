// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignOutButton } from "./sign-out-button";

const { hardNavigate, signOut } = vi.hoisted(() => ({
  hardNavigate: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@/lib/hard-navigate", () => ({ hardNavigate }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut } }));

function renderWithPersonalData() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(["reminders", "list"], [{ title: "繳房租" }]);
  queryClient.setQueryData(["me", "settings"], { digestPaused: true });
  render(
    <QueryClientProvider client={queryClient}>
      <SignOutButton />
    </QueryClientProvider>,
  );
  return queryClient;
}

describe("SignOutButton", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  // The redirect of a signed-out visit is covered in src/proxy.test.ts.
  it("US-02-AC1 clears every cached query and leaves with a full page load", async () => {
    signOut.mockResolvedValue({ error: null });
    const queryClient = renderWithPersonalData();

    await userEvent.click(screen.getByRole("button", { name: "登出" }));

    expect(queryClient.getQueryCache().getAll()).toEqual([]);
    expect(hardNavigate).toHaveBeenCalledExactlyOnceWith("/");
  });

  it("stays signed in and can be pressed again when sign-out fails", async () => {
    signOut.mockResolvedValue({ error: { message: "offline" } });
    const queryClient = renderWithPersonalData();

    await userEvent.click(screen.getByRole("button", { name: "登出" }));

    expect(hardNavigate).not.toHaveBeenCalled();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(2);
    expect(screen.getByRole("button", { name: "登出" })).toBeEnabled();
  });
});
