// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AppNav } from "./app-nav";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname }));

describe("AppNav", () => {
  it("marks only the current page's link", () => {
    usePathname.mockReturnValue("/reminders");
    render(<AppNav />);

    expect(screen.getByRole("link", { current: "page" })).toHaveAccessibleName(
      "提醒",
    );
  });
});
