// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import { AppNav } from "./app-nav";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname }));

describe("AppNav", () => {
  it("links to the reminders and the settings, in the spec's order", () => {
    usePathname.mockReturnValue("/dashboard");
    render(<AppNav />);

    const nav = screen.getByRole("navigation", { name: "主要導覽" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["提醒", "設定"]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/dashboard",
      "/settings",
    ]);
  });

  it("marks only the current page's link", () => {
    usePathname.mockReturnValue("/dashboard");
    const { rerender } = render(<AppNav />);

    expect(screen.getByRole("link", { current: "page" })).toHaveAccessibleName(
      "提醒",
    );

    usePathname.mockReturnValue("/settings");
    rerender(<AppNav />);

    expect(screen.getByRole("link", { current: "page" })).toHaveAccessibleName(
      "設定",
    );

    usePathname.mockReturnValue("/about");
    rerender(<AppNav />);

    expect(
      screen.queryByRole("link", { current: "page" }),
    ).not.toBeInTheDocument();
  });

  it("passes axe", async () => {
    usePathname.mockReturnValue("/dashboard");
    render(<AppNav />);
    await expectNoSeriousA11yIssues();
  });
});
