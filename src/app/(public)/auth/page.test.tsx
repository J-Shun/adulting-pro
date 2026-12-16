// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import AuthPage from "./page";

describe("the sign-in page", () => {
  it("US-21-AC3 has one sentence about data and a link to the rest", () => {
    render(<AuthPage />);

    const link = screen.getByRole("link", { name: "了解更多" });
    expect(link).toHaveAttribute("href", "/about");
    const paragraphs = screen.getAllByRole("paragraph");
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]!.textContent.match(/。/g)).toHaveLength(1);
  });

  it("passes axe", async () => {
    render(<AuthPage />);
    await expectNoSeriousA11yIssues();
  });
});
