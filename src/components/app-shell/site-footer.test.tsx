// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import AppLayout from "@/app/(app)/layout";
import PublicLayout from "@/app/(public)/layout";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }));

describe("the footer", () => {
  it.each([
    ["public", PublicLayout],
    ["signed-in", AppLayout],
  ])(
    "links to the about page and the handbooks below every %s page",
    (_name, Layout) => {
      render(
        <Layout params={Promise.resolve({})}>
          <main>內容</main>
        </Layout>,
      );

      const footer = screen.getByRole("contentinfo");
      expect(
        within(footer).getByRole("link", { name: "產品用途與資料使用原則" }),
      ).toHaveAttribute("href", "/about");
      expect(
        within(footer).getByRole("link", { name: "緊急手冊" }),
      ).toHaveAttribute("href", "/emergency");
      expect(screen.getByRole("main").compareDocumentPosition(footer)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    },
  );
});
