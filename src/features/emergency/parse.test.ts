import { describe, expect, it, vi } from "vitest";

import { TEST_HANDBOOKS } from "@/test/handbooks";

import { HANDBOOKS } from "./handbooks";
import { loadHandbooks, parseHandbook } from "./parse";

const frontmatter = [
  "---",
  "version: 1",
  "region: 測試地區",
  "sources:",
  "  - 測試來源 https://example.com/test",
  "verified_at: 2026-01-15",
  "order: 1",
  "---",
];
const body = ["", "# 測試標題", "", "## 測試步驟", "", "- 測試動作。"];

const file = (lines: string[]) => lines.join("\n");
const valid = file([...frontmatter, ...body]);

/** `valid` with one line (1-based) replaced, or removed when `to` is null. */
function withLine(line: number, to: string | null): string {
  const lines = [...frontmatter, ...body];
  if (to === null) lines.splice(line - 1, 1);
  else lines[line - 1] = to;
  return file(lines);
}

describe("official handbooks", () => {
  // Importing HANDBOOKS has already run every file through the parser.
  it("are never test samples", () => {
    for (const { title } of HANDBOOKS) {
      expect(title).not.toContain("測試範例");
    }
  });
});

describe("parseHandbook", () => {
  it("reads the frontmatter, the title, the intro and the steps", () => {
    const [first] = TEST_HANDBOOKS;

    expect(first).toEqual({
      slug: "test-sample-first",
      title: "【測試範例】第一篇測試手冊",
      intro: [
        [
          { text: "這是測試用的開場說明，", strong: false },
          { text: "不是", strong: true },
          { text: "真實內容。", strong: false },
        ],
      ],
      steps: [
        {
          title: "測試步驟甲",
          actions: [
            {
              parts: [{ text: "這是測試動作一。", strong: false }],
              key: false,
            },
            {
              parts: [{ text: "這是測試重點動作。", strong: true }],
              key: true,
            },
          ],
        },
        {
          title: "測試步驟乙",
          actions: [
            {
              parts: [
                { text: "這是測試動作二，含", strong: false },
                { text: "部分粗體", strong: true },
                { text: "文字。", strong: false },
              ],
              key: true,
            },
            {
              parts: [{ text: "這是測試動作三！", strong: false }],
              key: false,
            },
          ],
        },
      ],
      version: 2,
      region: "測試地區",
      sources: [
        { name: "測試來源甲", url: "https://example.com/test-source" },
        { name: "測試來源乙", url: "https://example.com/test-source-two" },
      ],
      verifiedAt: "2026-01-15",
      order: 1,
    });
  });

  it("reads every source, names with spaces included", () => {
    const sources = withLine(
      5,
      "  - 內政部 戶政司 https://a.tw\n  - 165 https://b.tw/x?y=1",
    );
    expect(parseHandbook("x", sources).sources).toEqual([
      { name: "內政部 戶政司", url: "https://a.tw" },
      { name: "165", url: "https://b.tw/x?y=1" },
    ]);
  });

  it("reads files saved with Windows line endings and a BOM", () => {
    const windows = `﻿${valid.replaceAll("\n", "\r\n")}`;
    expect(parseHandbook("x", windows)).toEqual(parseHandbook("x", valid));
  });

  it.each([
    ["no opening ---", file(body), 1, '"---"'],
    ["no closing ---", file(frontmatter.slice(0, -1)), 1, "Close"],
    ["a line that is not key: value", withLine(3, "region"), 3, "key: value"],
    ["a key written twice", withLine(6, "version: 2"), 6, "twice"],
    ["a missing field", withLine(6, null), 1, "verified_at"],
    ["an unknown field", withLine(3, "author: x"), 1, "author"],
    ["a version that is not a number", withLine(2, "version: v1"), 2, "1"],
    [
      "a source that is not https",
      withLine(5, "  - 來源 http://a.tw"),
      5,
      "名稱 https",
    ],
    ["a source without a name", withLine(5, "  - https://a.tw"), 5, "sources"],
    ["no sources", withLine(5, null), 4, "at least one"],
    [
      "sources written as one value",
      file([
        ...frontmatter.slice(0, 3),
        "sources: 來源 https://a.tw",
        ...frontmatter.slice(5),
      ]),
      4,
      "list",
    ],
    [
      "a list item without a list",
      withLine(3, "  - 來源 https://a.tw"),
      3,
      "must follow",
    ],
    [
      "a day that does not exist",
      withLine(6, "verified_at: 2026-02-30"),
      6,
      "verified_at",
    ],
    ["an order of zero", withLine(7, "order: 0"), 7, "order"],
  ])("refuses %s in the frontmatter", (_, source, line, message) => {
    expect(() => parseHandbook("x", source)).toThrow(
      new RegExp(`^line ${line}: [\\s\\S]*${message}`),
    );
  });

  it("refuses a verification date in the future", () => {
    vi.useFakeTimers({ now: new Date("2026-01-14T15:59:59Z") });
    try {
      // 23:59 on 2026-01-14 in Taipei: the 15th is still tomorrow.
      expect(() => parseHandbook("x", valid)).toThrow(/^line 6: [\s\S]*future/);
      vi.setSystemTime(new Date("2026-01-14T16:00:00Z"));
      expect(() => parseHandbook("x", valid)).not.toThrow();
    } finally {
      vi.useRealTimers();
    }
  });

  const at = (lines: string[]) => file([...frontmatter, ...lines]);
  // Body lines are counted from the first line after the frontmatter.
  it.each([
    ["text before the title", at(["前言。", "# 標題"]), 1, "# title"],
    ["two titles", at(["# 一", "# 二"]), 2, "one # title"],
    ["a numbered step", at(["# 標", "## 1. 先做"]), 2, "number"],
    ["a step called 步驟", at(["# 標", "## 步驟一"]), 2, "number"],
    [
      "a step without actions",
      at(["# 標", "## 甲", "## 乙", "- 做。"]),
      3,
      "no actions",
    ],
    ["an action outside a step", at(["# 標", "- 做。"]), 2, "under a ## step"],
    [
      "an action with no full stop",
      at(["# 標", "## 甲", "- 做"]),
      3,
      "End the action",
    ],
    [
      "two sentences in one action",
      at(["# 標", "## 甲", "- 先做。再做。"]),
      3,
      "One sentence",
    ],
    [
      "a question in an action",
      at(["# 標", "## 甲", "- 安全嗎？離開。"]),
      3,
      "One sentence",
    ],
    [
      "a paragraph inside a step",
      at(["# 標", "## 甲", "說明。"]),
      3,
      '"- " action',
    ],
    [
      "a paragraph over two lines",
      at(["# 標", "一行", "兩行", "## 甲", "- 做。"]),
      3,
      "one line",
    ],
    [
      "a nested list",
      at(["# 標", "## 甲", "- 做。", "  - 細節。"]),
      4,
      "left edge",
    ],
    ["a smaller heading", at(["# 標", "### 小"]), 2, "not supported"],
    ["a numbered list", at(["# 標", "## 甲", "1. 做。"]), 3, "not supported"],
    ["a quote", at(["# 標", "> 注意"]), 2, "not supported"],
    [
      "a link",
      at(["# 標", "## 甲", "- 看[這裡](https://a.tw)。"]),
      3,
      "Only \\*\\*bold\\*\\*",
    ],
    [
      "HTML",
      at(["# 標", "## 甲", "- <b>做</b>。"]),
      3,
      "Only \\*\\*bold\\*\\*",
    ],
    [
      "single-star italics",
      at(["# 標", "## 甲", "- *做*。"]),
      3,
      "Only \\*\\*bold\\*\\*",
    ],
    ["an unclosed bold", at(["# 標", "## 甲", "- **做。"]), 3, "not closed"],
    ["an empty bold", at(["# 標", "## 甲", "- ****做。"]), 3, "Empty"],
    ["a bold title", at(["# **標**", "## 甲", "- 做。"]), 1, "cannot be bold"],
    ["no steps", at(["# 標", "說明。"]), 2, "no ## steps"],
    ["a last step without actions", at(["# 標", "## 甲"]), 2, "last step"],
    ["no title at all", at([""]), 1, "no # title"],
  ])("refuses %s in the body", (_, source, line, message) => {
    expect(() => parseHandbook("x", source)).toThrow(
      new RegExp(`^line ${frontmatter.length + line}: .*${message}`, "s"),
    );
  });
});

describe("loadHandbooks", () => {
  const second = valid.replace("order: 1", "order: 2");

  it("lists the handbooks by their order, not their file names", () => {
    const handbooks = loadHandbooks({
      "a/alpha.md": second,
      "a/beta.md": valid,
    });
    expect(handbooks.map(({ slug }) => slug)).toEqual(["beta", "alpha"]);
  });

  it("names the file that is wrong", () => {
    const load = (files: Record<string, unknown>) => () => loadHandbooks(files);

    expect(load({ "a/fire.md": withLine(5, "  - x") })).toThrow(
      /^a\/fire\.md\nline 5: /,
    );
    expect(load({ "a/Fire_Safety.md": valid })).toThrow(
      /^a\/Fire_Safety\.md\n/,
    );
    expect(load({ "a/fire.md": 42 })).toThrow(/^a\/fire\.md\n.*\?raw/);
    expect(load({ "a/fire.md": valid, "a/flood.md": valid })).toThrow(
      /^flood\.md\n.*order 1/,
    );
  });
});
