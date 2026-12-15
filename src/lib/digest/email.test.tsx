import { describe, expect, it } from "vitest";

import type { DigestMessage } from "./sender";
import { digestSubject, renderDigestEmail } from "./email";

const APP_URL = "https://adulting.example.test";

const message: DigestMessage = {
  to: "owner@example.test",
  digestDate: "2026-12-15",
  today: [
    {
      itemId: "a",
      title: "繳房租",
      dueDate: "2026-12-14",
      status: { status: "overdue", daysOverdue: 1 },
      node: "overdue_1",
    },
    {
      itemId: "b",
      title: "汽車保養",
      dueDate: "2026-12-15",
      status: { status: "due_soon", daysLeft: 0 },
      node: "due",
    },
    {
      itemId: "c",
      title: "換護照",
      dueDate: "2027-01-14",
      status: { status: "normal", daysLeft: 30 },
      node: "lead",
    },
  ],
  upcoming: [
    {
      itemId: "d",
      title: "換濾網",
      dueDate: "2026-12-17",
      status: { status: "due_soon", daysLeft: 2 },
    },
  ],
};

describe("digestSubject", () => {
  it("gives the count and the day, never an item's name", () => {
    expect(digestSubject(message)).toBe(
      "今天有 3 件提醒・12/15（二）｜超越初級大人",
    );
  });
});

describe("renderDigestEmail", () => {
  it("lists today's items and the 3-day preview with their due dates", async () => {
    const { text } = await renderDigestEmail(message, APP_URL);

    expect(text).toContain("今日提醒事項");
    expect(text).toContain("接下來 3 天內到期");
    for (const title of ["繳房租", "汽車保養", "換護照", "換濾網"]) {
      expect(text).toContain(title);
    }
    expect(text).toContain("到期日 12/14（一）");
    expect(text).toContain("到期日 2027/1/14（四）");
    expect(text.indexOf("換護照")).toBeLessThan(text.indexOf("換濾網"));
  });

  it("shows every status as a symbol and words, not color alone", async () => {
    const { text } = await renderDigestEmail(message, APP_URL);

    expect(text).toContain("⚠ 逾期 1 天");
    expect(text).toContain("⏰ 今天到期");
    expect(text).toContain("📅 正常");
    expect(text).toContain("⏰ 2 天後到期");
  });

  it("links each item and the button to the dashboard on APP_URL", async () => {
    const { html } = await renderDigestEmail(message, `${APP_URL}/`);

    const links = [...html.matchAll(/href="([^"]+)"/g)].map(([, url]) => url);
    expect(links.filter((url) => url === `${APP_URL}/dashboard`)).toHaveLength(
      // 4 items and the button.
      5,
    );
    expect(links).toContain(`${APP_URL}/about`);
    expect(links.every((url) => url!.startsWith(APP_URL))).toBe(true);
  });

  it("leaves out the preview section when nothing is due in the next 3 days", async () => {
    const { text } = await renderDigestEmail(
      { ...message, upcoming: [] },
      APP_URL,
    );

    expect(text).not.toContain("接下來 3 天內到期");
  });

  it("escapes item names instead of treating them as HTML", async () => {
    const { html } = await renderDigestEmail(
      {
        ...message,
        today: [{ ...message.today[0]!, title: '<img src="x">繳費' }],
      },
      APP_URL,
    );

    expect(html).not.toContain('<img src="x">');
    expect(html).toContain("&lt;img");
  });

  it("shows a status that cannot normally reach an email plainly, in words", async () => {
    const { text } = await renderDigestEmail(
      {
        ...message,
        today: [{ ...message.today[0]!, status: { status: "completed" } }],
      },
      APP_URL,
    );

    expect(text).toContain("• 已完成");
  });
});
