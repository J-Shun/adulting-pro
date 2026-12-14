import { describe, expect, it } from "vitest";

import { todayInTaipei } from "@/lib/date";

import { loadContent } from "./load";
import { templateSchema, type Template } from "./schema";
import { findTemplate, TEMPLATES } from "./templates";

const valid = {
  id: "water-filter",
  title: "濾水器濾芯更換",
  category: "居家",
  schedule: {
    kind: "recurring",
    recurrenceMode: "completion_based",
    interval: { value: 6, unit: "month" },
  },
  leadDays: 7,
  basis: "依製造商說明。",
  sources: [{ name: "標準檢驗局", url: "https://www.bsmi.gov.tw/" }],
  verifiedAt: "2026-12-14",
} satisfies Template;

const yearlyMay1 = {
  kind: "recurring",
  recurrenceMode: "fixed_due_date",
  interval: { value: 1, unit: "year" },
  firstDue: { month: 5, day: 1 },
};
const filing = {
  start: "2026-05-01",
  end: "2026-06-01",
  source: { name: "財政部", url: "https://www.mof.gov.tw/" },
};

describe("template files", () => {
  // Importing TEMPLATES has already run every file through the schema.
  it("loads the 16 templates of the MVP", () => {
    expect(TEMPLATES).toHaveLength(16);
    expect(findTemplate("income-tax")?.title).toContain("綜所稅");
    expect(findTemplate("no-such-template")).toBeUndefined();
  });

  it.each(TEMPLATES)("$id was not verified in the future", (template) => {
    expect(template.verifiedAt <= todayInTaipei()).toBe(true);
  });
});

describe("templateSchema", () => {
  it("accepts a valid template", () => {
    expect(templateSchema.safeParse(valid).error).toBeUndefined();
  });

  it.each([
    ["null lead days", { leadDays: null }, "leadDays"],
    ["lead days that are not a choice", { leadDays: 3 }, "leadDays"],
    ["an unknown category", { category: "財務" }, "category"],
    ["a day that does not exist", { verifiedAt: "2026-02-30" }, "verifiedAt"],
    ["a preset interval without a source", { sources: [] }, "sources"],
    [
      "a source that is not https",
      { sources: [{ name: "x", url: "http://example.com" }] },
      "sources",
    ],
    [
      "an interval above the limit",
      {
        schedule: { ...valid.schedule, interval: { value: 11, unit: "year" } },
      },
      "schedule",
    ],
    [
      "a missing interval",
      { schedule: { kind: "recurring", recurrenceMode: "fixed_due_date" } },
      "schedule",
    ],
    [
      "a first due date without an interval",
      { schedule: { ...yearlyMay1, interval: null } },
      "schedule",
    ],
    [
      "a filing period without a first due date",
      { taxFiling: filing },
      "taxFiling",
    ],
    [
      "a filing period that ends before it starts",
      { schedule: yearlyMay1, taxFiling: { ...filing, end: "2026-04-30" } },
      "taxFiling",
    ],
    ["a field that does not exist", { nextStep: "x" }, undefined],
  ])("rejects %s", (_, change, field) => {
    const { error } = templateSchema.safeParse({ ...valid, ...change });
    expect(error?.issues.map(({ path }) => path[0])).toEqual([field]);
  });
});

describe("loadContent", () => {
  it("names the file that is wrong", () => {
    const load = (files: Record<string, unknown>) => () =>
      loadContent(templateSchema, files);

    expect(
      load({ "a/water-filter.json": { ...valid, leadDays: null } }),
    ).toThrow(/a\/water-filter\.json[\s\S]*leadDays/);
    expect(load({ "a/filter.json": valid })).toThrow(/a\/filter\.json/);
  });
});
