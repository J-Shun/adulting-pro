// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SignInOrBack } from "./site-header";

const { headers } = vi.hoisted(() => ({ headers: vi.fn() }));
vi.mock("next/headers", () => ({ headers }));

describe("SignInOrBack", () => {
  it.each([
    ["a visitor", "", "登入", "/auth"],
    [
      "someone signed in",
      "better-auth.session_token=some-token",
      "回到提醒",
      "/dashboard",
    ],
  ])("offers %s the right way on", async (_who, cookie, label, href) => {
    headers.mockResolvedValue(new Headers({ cookie }));

    render(await SignInOrBack());

    expect(screen.getByRole("link", { name: label })).toHaveAttribute(
      "href",
      href,
    );
  });
});
