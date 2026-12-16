// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import Home from "./page";

describe("the home page", () => {
  it("leads straight to the handbooks, without signing in", () => {
    render(<Home />);

    expect(
      screen.getByRole("link", { name: "直接查看緊急手冊" }),
    ).toHaveAttribute("href", "/emergency");
  });

  it("passes axe", async () => {
    render(<Home />);
    await expectNoSeriousA11yIssues();
  });
});
