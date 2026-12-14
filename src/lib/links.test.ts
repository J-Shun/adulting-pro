import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { splitLinks } from "./links";

const addressesIn = (text: string) =>
  splitLinks(text).flatMap(({ href }) => href ?? []);

describe("splitLinks", () => {
  it("finds every address and keeps the text around them", () => {
    expect(
      splitLinks("官網\nhttps://tax.nat.gov.tw/\n或 http://a.tw?x=1&y=2 查詢"),
    ).toEqual([
      { text: "官網\n" },
      { text: "https://tax.nat.gov.tw/", href: "https://tax.nat.gov.tw/" },
      { text: "\n或 " },
      { text: "http://a.tw?x=1&y=2", href: "http://a.tw?x=1&y=2" },
      { text: " 查詢" },
    ]);
  });

  it.each([
    ["請看https://a.tw/b。", "https://a.tw/b"],
    ["「https://a.tw/b」，", "https://a.tw/b"],
    ["（https://a.tw/b）", "https://a.tw/b"],
    ["https://a.tw/b查詢", "https://a.tw/b"],
    ["See (https://a.tw/b).", "https://a.tw/b"],
    ["https://a.tw/b, then", "https://a.tw/b"],
    ["https://a.tw/wiki/Tax_(law)", "https://a.tw/wiki/Tax_(law)"],
    ['<a href="https://a.tw/b">c</a>', "https://a.tw/b"],
  ])("ends the address in %j where it ends", (text, address) => {
    expect(addressesIn(text)).toEqual([address]);
  });

  it.each([
    "",
    "匯款給房東",
    "javascript:alert(1)",
    "data:text/html,hi",
    "ftp://a.tw",
    "www.a.tw",
    "https://",
    "https://...",
  ])("finds no address in %j", (text) => {
    expect(addressesIn(text)).toEqual([]);
  });

  it("never loses or changes any text, and links only to web pages", () => {
    const piece = fc.oneof(
      fc.string(),
      fc.webUrl(),
      fc.constantFrom("https://", "http://(", "。", ")", "\n", "javascript:"),
    );
    fc.assert(
      fc.property(fc.array(piece), (pieces) => {
        const text = pieces.join("");
        const parts = splitLinks(text);
        expect(parts.map((part) => part.text).join("")).toBe(text);
        for (const { href } of parts) {
          if (href !== undefined) {
            expect(new URL(href).protocol).toMatch(/^https?:$/);
          }
        }
      }),
    );
  });
});
