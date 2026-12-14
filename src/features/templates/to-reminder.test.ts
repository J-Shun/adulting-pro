import { describe, expect, it } from "vitest";

import { NOTE_MAX, reminderValuesSchema } from "@/features/reminders/schemas";
import { computeStatus, todayInTaipei } from "@/lib/date";

import type { Template } from "./schema";
import { findTemplate, TEMPLATES } from "./templates";
import { templateSetup, templateToReminder } from "./to-reminder";

const TODAY = "2026-04-10";
const tax = findTemplate("income-tax")!;

const dueOn = (today: string) => templateToReminder(tax, today).nextDueDate;
const taxNoteOn = (today: string) => templateToReminder(tax, today).note;

describe("templateToReminder", () => {
  // A year with a verified filing period and one without: the two notes differ.
  const cases = TEMPLATES.flatMap((template) =>
    [TODAY, "2030-01-01"].map((today) => ({
      id: template.id,
      template,
      today,
    })),
  );

  it.each(cases)("$id on $today is a valid reminder", ({ template, today }) => {
    const values = templateToReminder(template, today);

    expect(reminderValuesSchema.parse(values)).toEqual(values);
    expect(values.leadDays).not.toBeNull();
    // Leaves the user at least 400 characters for notes of their own.
    expect(values.note!.length).toBeLessThanOrEqual(NOTE_MAX - 400);
  });

  it("US-22-AC5 leaves every personal date empty; only tax filing, the same day for everyone, has one", () => {
    const dated = TEMPLATES.filter(
      (template) => templateToReminder(template, TODAY).nextDueDate !== null,
    );
    expect(dated.map(({ id }) => id)).toEqual(["income-tax"]);
  });

  it("writes the sources below the basis, and none when there are none", () => {
    expect(
      templateToReminder(findTemplate("lease-expiry")!, TODAY).note,
    ).toMatch(
      /^提前 2 個月[\s\S]+\n\n資料來源：\n民法第 451 條\nhttps:\/\/\S+\n\n查證日期：\d{4}\/\d\d\/\d\d$/,
    );
    expect(templateToReminder(findTemplate("rent")!, TODAY).note).toMatch(
      /^繳款週期與日期依租約為準。\n\n查證日期：[\d/]+$/,
    );
  });
});

describe("the tax reminder's date", () => {
  it.each([
    ["2026-04-30", "2026-05-01"],
    ["2026-05-01", "2026-05-01"],
    ["2026-05-02", "2027-05-01"],
  ])("created on %s is due on %s", (today, expected) => {
    expect(dueOn(today)).toBe(expected);
  });

  it("changes to next year at midnight in Taipei, not in UTC", () => {
    const lastSecond = new Date("2026-05-01T15:59:59Z");
    const midnight = new Date("2026-05-01T16:00:00Z");
    expect(dueOn(todayInTaipei(lastSecond))).toBe("2026-05-01");
    expect(dueOn(todayInTaipei(midnight))).toBe("2027-05-01");
  });
});

describe("the tax reminder's note", () => {
  // Its own dates, so next year's update to the file keeps these.
  const verified: Template = {
    ...tax,
    verifiedAt: "2026-04-20",
    taxFiling: {
      start: "2026-05-01",
      end: "2026-06-01",
      source: { name: "財政部公告", url: "https://www.mof.gov.tw/notice" },
    },
  };

  it("US-13-AC1 names the tax year, the Ministry of Finance source and the verification date", () => {
    const { note } = templateToReminder(verified, "2026-05-01");
    expect(note).toContain("適用年度：114 年度所得（115 年申報）");
    expect(note).toContain("申報期間：2026/05/01 至 2026/06/01");
    expect(note).toContain("財政部公告\nhttps://www.mof.gov.tw/notice");
    expect(note).toContain("財政部電子申報繳稅服務網\nhttps://tax.nat.gov.tw/");
    expect(note).toContain("查證日期：2026/04/20");
  });

  it("US-13-AC2 gives no filing period for a year that is not verified yet", () => {
    const { note } = templateToReminder(verified, "2026-05-02");
    expect(note).toContain("適用年度：115 年度所得（116 年申報）");
    expect(note).toContain("申報期間：尚未查證，請以財政部公告為準");
    // Neither the old period nor its announcement.
    expect(note).not.toMatch(/\b0?[56]\/\d|mof\.gov\.tw\/notice/);
  });

  it("always says which year it is about", () => {
    expect(taxNoteOn("2040-01-01")).toContain("適用年度：128 年度所得");
  });
});

describe("templateSetup", () => {
  it("sorts the templates as in PRD 6.3", () => {
    const idsOf = (setup: string) =>
      TEMPLATES.filter((template) => templateSetup(template) === setup).map(
        ({ id }) => id,
      );
    expect(idsOf("ready")).toEqual(["income-tax"]);
    expect(idsOf("needs_schedule")).toEqual([
      "car-inspection",
      "car-maintenance",
      "health-checkup",
      "insurance-premium",
      "rent",
      "scooter-maintenance",
    ]);
    expect(idsOf("needs_date")).toHaveLength(9);
  });

  it.each(TEMPLATES)("$id is 'needs setup' unless it is ready", (template) => {
    const status = computeStatus(
      { ...templateToReminder(template, TODAY), lifecycle: "active" },
      TODAY,
      7,
    );
    expect(status.status === "needs_setup").toBe(
      templateSetup(template) !== "ready",
    );
  });
});
