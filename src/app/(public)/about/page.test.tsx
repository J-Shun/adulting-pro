// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

import { WELCOME_SUMMARY } from "@/features/account/welcome";
import { expectNoSeriousA11yIssues } from "@/test/axe";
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
      "怎麼寄信給你",
      "如何刪除帳號",
    ]);
  });

  it("names everything stored about a user, used or not", () => {
    render(<AboutPage />);

    const stored = screen.getByRole("region", { name: "我們保存哪些資料" });
    for (const data of [
      "Email",
      "帳號識別碼",
      "大頭照",
      "IP 位址",
      "瀏覽器資訊",
      "提前天數",
      "單項 Email 開關",
      "暫停全部 Email",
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

  it("says the Google sign-in tokens are discarded, not stored", () => {
    render(<AboutPage />);

    // src/lib/auth-tokens.ts: the account table never keeps them.
    const stored = screen.getByRole("region", { name: "我們保存哪些資料" });
    const tokens = within(stored).getByText("Google 登入憑證").closest("div");
    expect(tokens).toHaveTextContent("登入完成後就丟棄，不保存");
    expect(stored).not.toHaveTextContent("目前沒有再用到");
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
    expect(stored).toHaveTextContent("狀態記為「未寄出」");
    expect(stored).toHaveTextContent("記為「寄送失敗」");
  });

  it("says when a failed email is tried again, and that it is then shown on the site", () => {
    render(<AboutPage />);

    const email = screen.getByRole("region", { name: "怎麼寄信給你" });
    expect(email).toHaveTextContent("11 點到 12 點之間再試一次");
    expect(email).toHaveTextContent("不再補寄");
    expect(email).toHaveTextContent("登入後於網站上方顯示提示");
  });

  it("marks nothing as in progress: every feature it describes works", () => {
    const { container } = render(<AboutPage />);

    expect(container).not.toHaveTextContent("開發中");
  });

  it("describes account deletion as it works", () => {
    render(<AboutPage />);

    const deletion = screen.getByRole("region", { name: "如何刪除帳號" });
    expect(deletion).toHaveTextContent("5 分鐘內重新以 Google 登入同一個帳號");
    expect(deletion).toHaveTextContent("無法復原");
    expect(deletion).toHaveTextContent("寄信服務商的寄送紀錄");
  });

  it("mentions no feature dropped from the MVP", () => {
    const { container } = render(<AboutPage />);

    // Life Vault, offline handbooks and the rental leak/outage handbook were
    // dropped or held back; the page only describes what exists (PRD 11.1).
    expect(container).not.toHaveTextContent("Life Vault");
    expect(container).not.toHaveTextContent("離線");
    expect(container).not.toHaveTextContent("漏水");
  });

  it("describes the digest and pausing all email as working", () => {
    render(<AboutPage />);

    const what = screen.getByRole("region", { name: "這是什麼" });
    expect(
      within(what)
        .getByText(/^每日摘要信：/)
        .closest("li"),
    ).not.toHaveTextContent("開發中");

    const email = screen.getByRole("region", { name: "怎麼寄信給你" });
    expect(email).toHaveTextContent("不含備註");
    expect(within(email).queryByText("開發中")).not.toBeInTheDocument();
    expect(email).toHaveTextContent("在設定頁「暫停全部 Email」");
    expect(email).toHaveTextContent("不含內容的帳號識別碼");
  });

  it("passes axe", async () => {
    render(<AboutPage />);
    await expectNoSeriousA11yIssues();
  });
});
