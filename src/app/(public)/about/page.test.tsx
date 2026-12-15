// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

import { WELCOME_SUMMARY } from "@/features/account/welcome";
import { config } from "@/proxy";

import AboutPage from "./page";

// Has a test of its own; reading cookies needs a request.
vi.mock("@/components/app-shell/site-header", () => ({
  SiteHeader: () => null,
}));

describe("the about page", () => {
  it("US-21-AC1 opens without signing in, and covers every topic", () => {
    // Nothing redirects a visitor, and the page itself asks for no session.
    expect(
      unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/about" }),
    ).toBe(false);
    render(<AboutPage />);

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual([
      "這是什麼",
      "這不是什麼",
      "我們保存哪些資料",
      "資料放在哪裡",
      "怎麼寄信給你開發中",
      "如何刪除帳號開發中",
    ]);
  });

  it("names everything stored about a user, used or not", () => {
    render(<AboutPage />);

    const stored = screen.getByRole("region", { name: "我們保存哪些資料" });
    for (const data of [
      "Email",
      "帳號識別碼",
      "大頭照",
      "登入憑證",
      "IP 位址",
      "瀏覽器資訊",
    ]) {
      expect(stored).toHaveTextContent(data);
    }
    expect(within(stored).queryByText("開發中")).not.toBeInTheDocument();
  });

  it("US-21-AC4 says everything the welcome dialog says", () => {
    const { container } = render(<AboutPage />);

    for (const sentence of WELCOME_SUMMARY) {
      expect(container.textContent).toContain(sentence);
    }
  });

  it("says what the Starter Pack keeps, and when the welcome was seen", () => {
    render(<AboutPage />);

    const stored = screen.getByRole("region", { name: "我們保存哪些資料" });
    expect(stored).toHaveTextContent("Starter Pack 的回答不會保存");
    expect(stored).toHaveTextContent("歡迎視窗出現的時間");
  });

  it("says what the digest records keep", () => {
    render(<AboutPage />);

    const stored = screen.getByRole("region", { name: "我們保存哪些資料" });
    expect(stored).toHaveTextContent("寄信紀錄");
    expect(stored).toHaveTextContent(
      "每封摘要信的日期、寄送狀態、嘗試次數和錯誤訊息",
    );
  });
});
