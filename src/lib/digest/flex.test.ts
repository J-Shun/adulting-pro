import { describe, expect, it } from "vitest";

import { TITLE_MAX } from "@/features/reminders/schemas";

import { digestAltText, digestFlexMessage, type FlexMessage } from "./flex";
import type { DigestMessage } from "./sender";

const APP_URL = "https://adulting.example.test";

const message: DigestMessage = {
  to: "U0123456789abcdef0123456789abcdef",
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
      title: "換護照",
      dueDate: "2027-01-14",
      status: { status: "due_soon", daysLeft: 30 },
      node: "lead",
    },
  ],
  upcoming: [
    {
      itemId: "c",
      title: "換濾網",
      dueDate: "2026-12-17",
      status: { status: "normal", daysLeft: 2 },
    },
  ],
};

/** `count` items of today's section, named "<prefix> 1", "<prefix> 2", … */
function manyToday(count: number, prefix = "提醒"): DigestMessage["today"] {
  return Array.from({ length: count }, (_, index) => ({
    ...message.today[0]!,
    itemId: `${prefix}-${index}`,
    title: `${prefix} ${index + 1}`,
  }));
}

/** Every line of text on the card, top to bottom; spans joined. */
function linesOf(flex: FlexMessage): string[] {
  const lines: string[] = [];
  const visit = (node: unknown) => {
    const { type, text, contents } = node as {
      type: string;
      text?: string;
      contents?: unknown[];
    };
    if (type === "text") {
      lines.push(
        text ??
          contents!.map((span) => (span as { text: string }).text).join(""),
      );
    } else contents?.forEach(visit);
  };
  visit(flex.contents.body);
  return lines;
}

describe("the digest's LINE message", () => {
  it("US-15-AC7 the notification text has only the count and the date, no item name", () => {
    expect(digestAltText(message)).toBe("今天有 2 件提醒・12/15（二）");
    expect(digestFlexMessage(message, APP_URL).altText).toBe(
      "今天有 2 件提醒・12/15（二）",
    );
  });

  it("US-15-AC8 lists only the first 10 of today's items and says how many are left", () => {
    const flex = digestFlexMessage(
      { ...message, today: manyToday(12), upcoming: [] },
      APP_URL,
    );

    const lines = linesOf(flex);
    expect(lines).toContain("提醒 10");
    expect(lines).not.toContain("提醒 11");
    expect(lines.at(-1)).toBe("還有 2 項，請到網站查看");
    // The notification still counts all of them.
    expect(flex.altText).toContain("今天有 12 件提醒");
  });

  it("lists exactly 10 items without a 'more' line", () => {
    const lines = linesOf(
      digestFlexMessage({ ...message, today: manyToday(10) }, APP_URL),
    );

    expect(lines).toContain("提醒 10");
    expect(lines.join()).not.toContain("還有");
  });

  it("limits the 3-day preview the same way", () => {
    const lines = linesOf(
      digestFlexMessage({ ...message, upcoming: manyToday(11) }, APP_URL),
    );

    expect(lines).not.toContain("提醒 11");
    expect(lines.at(-1)).toBe("還有 1 項，請到網站查看");
  });

  it("shows today's items, then the preview, with due dates and a symbol and words for each status", () => {
    expect(linesOf(digestFlexMessage(message, APP_URL))).toEqual([
      "超越初級大人",
      "12/15（二）的提醒",
      "今日提醒事項",
      "繳房租",
      "到期日 12/14（一）　⚠ 逾期 1 天",
      "換護照",
      "到期日 2027/1/14（四）　⏰ 30 天後到期",
      "接下來 3 天內到期",
      "換濾網",
      "到期日 12/17（四）　📅 正常",
    ]);
  });

  it("leaves out the preview section when nothing is due in the next 3 days", () => {
    const lines = linesOf(
      digestFlexMessage({ ...message, upcoming: [] }, APP_URL),
    );

    expect(lines).not.toContain("接下來 3 天內到期");
  });

  it("shows a status that cannot normally reach a digest plainly, in words", () => {
    const lines = linesOf(
      digestFlexMessage(
        {
          ...message,
          today: [{ ...message.today[0]!, status: { status: "completed" } }],
        },
        APP_URL,
      ),
    );

    expect(lines).toContain("到期日 12/14（一）　• 已完成");
  });

  it("opens the dashboard on APP_URL in the phone's own browser", () => {
    const { footer } = digestFlexMessage(message, `${APP_URL}/`).contents;

    expect(footer.contents).toEqual([
      expect.objectContaining({
        action: {
          type: "uri",
          label: "打開儀表板",
          uri: `${APP_URL}/dashboard?openExternalBrowser=1`,
        },
      }),
    ]);
  });

  it("stays under LINE's 30 KB card limit with full sections of the longest names", () => {
    const full = manyToday(50).map((item) => ({
      ...item,
      title: "字".repeat(TITLE_MAX),
    }));
    const flex = digestFlexMessage(
      { ...message, today: full, upcoming: full },
      APP_URL,
    );

    const bytes = new TextEncoder().encode(JSON.stringify(flex.contents));
    expect(bytes.length).toBeLessThan(30_000);
  });
});
