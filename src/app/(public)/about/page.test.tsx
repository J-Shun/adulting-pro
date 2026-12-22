// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

import { WELCOME_SUMMARY } from "@/features/account/welcome";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { digestFlexMessage } from "@/lib/digest/flex";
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
      "先看重點",
      "這是什麼",
      "這不是什麼",
      "我們保存哪些資料",
      "資料放在哪裡",
      "怎麼推送給你",
      "連結 LINE",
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
      "是否列入每日摘要",
      "暫停每日摘要",
      "LINE 使用者識別碼",
      "連結時間",
      "是否為官方帳號的好友",
    ]) {
      expect(stored).toHaveTextContent(data);
    }
  });

  it("says for each kind of data what it is for and when it is deleted", () => {
    render(<AboutPage />);

    const table = screen.getByRole("table", { name: "保存的資料" });
    const [header, ...rows] = within(table).getAllByRole("row");
    expect(
      within(header!)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["資料", "保存什麼", "用來做什麼", "何時刪除"]);
    expect(rows).toHaveLength(8);
    for (const row of rows) {
      const cells = within(row).getAllByRole("cell");
      expect(cells).toHaveLength(3);
      expect(cells[2]).toHaveTextContent("刪除");
    }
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
    expect(stored).toHaveTextContent("摘要紀錄");
    expect(stored).toHaveTextContent(
      "嘗試次數、LINE 的訊息識別碼、避免重複推送的隨機代碼、錯誤訊息",
    );
    const row = within(stored).getByRole("row", { name: /^摘要紀錄/ });
    expect(row).toHaveTextContent("每則摘要的日期、推送狀態");
    expect(stored).toHaveTextContent("狀態記為「未推送」");
    expect(stored).toHaveTextContent("記為「沒有送出」");
  });

  it("says when a failed digest is tried again, and that it is then shown on the site", () => {
    render(<AboutPage />);

    const delivery = screen.getByRole("region", { name: "怎麼推送給你" });
    expect(delivery).toHaveTextContent("11 點到 12 點之間再試一次");
    expect(delivery).toHaveTextContent("不再補送");
    expect(delivery).toHaveTextContent("登入後於網站上方顯示提示");
  });

  it("marks nothing as in progress and no longer says the digest is an email", () => {
    const { container } = render(<AboutPage />);

    expect(container).not.toHaveTextContent("開發中");
    expect(container).not.toHaveTextContent(/Resend|信箱|摘要信|提醒信/);
  });

  it("says the LINE link keeps no name, picture, email or token, and can be removed", () => {
    render(<AboutPage />);

    const stored = screen.getByRole("region", { name: "我們保存哪些資料" });
    expect(stored).toHaveTextContent("不保存 LINE 的暱稱、大頭照或 Email");
    expect(
      within(stored).getByRole("row", { name: /^LINE 連結/ }),
    ).toHaveTextContent("解除連結或刪除帳號時");
    const tokens = within(stored).getByText("LINE 連結憑證").closest("div");
    expect(tokens).toHaveTextContent("確認後就丟棄，不保存");

    const linking = screen.getByRole("region", { name: "連結 LINE" });
    expect(linking).toHaveTextContent("不能用來登入");
    expect(linking).toHaveTextContent("隨時在設定頁解除連結");
  });

  it("US-21-AC5 says digests sent to LINE cannot be taken back or deleted, even after deleting the account", () => {
    render(<AboutPage />);

    const delivery = screen.getByRole("region", { name: "怎麼推送給你" });
    expect(delivery).toHaveTextContent(
      "本站無法收回或刪除，刪除帳號後也會留著",
    );
    const deletion = screen.getByRole("region", { name: "如何刪除帳號" });
    expect(deletion).toHaveTextContent("已送到 LINE 的摘要不會因此消失");
  });

  it("US-21-AC6 shows what cannot be undone without opening any details", () => {
    const { container } = render(<AboutPage />);

    const details = container.querySelectorAll("details");
    expect(details.length).toBeGreaterThan(0);
    for (const element of details) {
      expect(element).not.toHaveAttribute("open");
      element.remove();
    }
    expect(container).toHaveTextContent(
      "本站無法收回或刪除，刪除帳號後也會留著",
    );
    expect(container).toHaveTextContent("刪除後無法復原");
  });

  it("draws the LINE message as the real one looks", () => {
    render(<AboutPage />);

    const message = digestFlexMessage(
      {
        to: "U0",
        digestDate: "2026-12-15",
        today: [
          {
            itemId: "1",
            title: "房租繳納",
            dueDate: "2026-12-15",
            status: { status: "due_soon", daysLeft: 0 },
            node: "due",
          },
          {
            itemId: "2",
            title: "洗牙",
            dueDate: "2026-12-29",
            status: { status: "due_soon", daysLeft: 14 },
            node: "lead",
          },
        ],
        upcoming: [
          {
            itemId: "3",
            title: "冷氣濾網清潔",
            dueDate: "2026-12-17",
            status: { status: "normal", daysLeft: 2 },
          },
        ],
      },
      "https://example.test",
    );
    expect(screen.getByTestId("notification").textContent).toBe(
      message.altText,
    );
    // Every text of the real card, in order.
    const texts: string[] = [];
    JSON.stringify(message.contents, (key, value: unknown) => {
      if ((key === "text" || key === "label") && typeof value === "string") {
        texts.push(value);
      }
      return value;
    });
    expect(screen.getByTestId("card").textContent).toBe(texts.join(""));
  });

  it("describes account deletion as it works", () => {
    render(<AboutPage />);

    const deletion = screen.getByRole("region", { name: "如何刪除帳號" });
    expect(deletion).toHaveTextContent("5 分鐘內重新以 Google 登入同一個帳號");
    expect(deletion).toHaveTextContent("無法復原");
    expect(deletion).toHaveTextContent("LINE 連結");
  });

  it("mentions no feature dropped from the MVP", () => {
    const { container } = render(<AboutPage />);

    // The page only describes what exists (PRD 11.1).
    expect(container).not.toHaveTextContent("Life Vault");
    expect(container).not.toHaveTextContent("離線");
    expect(container).not.toHaveTextContent("手冊");
  });

  it("says where the digest goes, what it shows and how to stop it", () => {
    render(<AboutPage />);

    const what = screen.getByRole("region", { name: "這是什麼" });
    expect(within(what).getByText("每日摘要").closest("li")).toHaveTextContent(
      "推送到你的 LINE",
    );

    const delivery = screen.getByRole("region", { name: "怎麼推送給你" });
    expect(delivery).toHaveTextContent("不含備註");
    expect(delivery).toHaveTextContent("通知只顯示件數與日期");
    expect(delivery).toHaveTextContent("取消「列入每日摘要」");
    expect(delivery).toHaveTextContent("在設定頁打開「暫停每日摘要」");
  });

  it("passes axe", async () => {
    render(<AboutPage />);
    await expectNoSeriousA11yIssues();
  });
});
