// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import Home from "./page";

describe("the home page", () => {
  it("US-01-AC6 offers Google sign-in with the data summary, and the handbooks without signing in", () => {
    render(<Home />);

    expect(
      screen.getByRole("button", { name: "使用 Google 登入" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/我們用你的 Google 名稱與 Email 登入/),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "了解更多" })).toHaveAttribute(
      "href",
      "/about",
    );
    expect(
      screen.getByRole("link", { name: "直接查看緊急手冊" }),
    ).toHaveAttribute("href", "/emergency");
  });

  it("explains the four parts of the product and is no longer marked as in progress", () => {
    render(<Home />);

    const features = screen.getByRole("region", { name: "可以幫你做什麼" });
    for (const name of ["提醒", "Starter Pack", "LINE 每日摘要", "緊急手冊"]) {
      expect(features).toHaveTextContent(name);
    }
    expect(screen.queryByText(/開發中/)).toBeNull();
  });

  it("has the visitor header with a sign-in link", () => {
    render(<Home />);

    const header = screen.getByRole("banner");
    expect(header).toContainElement(screen.getByRole("link", { name: "登入" }));
    expect(screen.getByRole("link", { name: "登入" })).toHaveAttribute(
      "href",
      "/auth",
    );
  });

  it("passes axe", async () => {
    render(<Home />);
    await expectNoSeriousA11yIssues();
  });
});
