import { describe, expect, it } from "vitest";

import { PACKS, suggestTemplates, type PackAnswers } from "./packs";
import { packSchema, type Pack } from "./schema";
import { TEMPLATES } from "./templates";

const starter = PACKS.find(({ id }) => id === "starter")!;

const suggestedIds = (answers: PackAnswers) =>
  suggestTemplates(starter, answers).map(({ template }) => template.id);

const ALL_YES = { renting: true, car: true, scooter: true, pet: true };

describe("pack files", () => {
  // Answering "yes" to everything looks up every template of the pack, so
  // this fails for a pack that names one that does not exist.
  it.each(PACKS)("$id names only templates that exist", (pack) => {
    const yes = Object.fromEntries(pack.questions.map(({ id }) => [id, true]));
    expect(suggestTemplates(pack, yes)).toHaveLength(pack.templates.length);
  });

  it("the Starter Pack covers all 16 templates with its 4 questions", () => {
    expect(starter.questions.map(({ id }) => id)).toEqual([
      "renting",
      "car",
      "scooter",
      "pet",
    ]);
    expect(suggestedIds(ALL_YES).toSorted()).toEqual(
      TEMPLATES.map(({ id }) => id).toSorted(),
    );
  });
});

describe("suggestTemplates", () => {
  it("US-10-AC2 leaves out the templates of a question answered 'no' or skipped", () => {
    const all = suggestedIds(ALL_YES);
    const dependent = {
      renting: ["rent", "lease-expiry"],
      car: ["car-inspection", "car-maintenance"],
      scooter: ["scooter-emission-test", "scooter-maintenance"],
      pet: ["pet-checkup"],
    };

    for (const [question, ids] of Object.entries(dependent)) {
      const rest = all.filter((id) => !ids.includes(id));
      for (const answer of [false, null]) {
        expect(suggestedIds({ ...ALL_YES, [question]: answer })).toEqual(rest);
      }
    }
    // Everything skipped: only the templates that suit everyone.
    const tied = Object.values(dependent).flat();
    expect(suggestedIds({})).toEqual(all.filter((id) => !tied.includes(id)));
  });

  it("US-10-AC3 checks what is costly to forget, and leaves upkeep unchecked", () => {
    const suggestions = suggestTemplates(starter, ALL_YES);
    const idsWhere = (checked: boolean) =>
      suggestions
        .filter((suggestion) => suggestion.checked === checked)
        .map(({ template }) => template.id);

    expect(idsWhere(true)).toEqual([
      "income-tax",
      "insurance-premium",
      "passport",
      "credit-card",
      "rent",
      "lease-expiry",
      "health-checkup",
      "dental-cleaning",
      "car-inspection",
      "scooter-emission-test",
    ]);
    expect(idsWhere(false)).toEqual([
      "car-maintenance",
      "scooter-maintenance",
      "pet-checkup",
      "water-filter",
      "ac-filter",
      "emergency-kit",
    ]);
  });

  it("names the pack when a template does not exist", () => {
    const pack: Pack = {
      ...starter,
      templates: [
        { templateId: "gone", showWhen: null, checked: true, reason: "x" },
      ],
    };
    expect(() => suggestTemplates(pack, {})).toThrow(/starter.*gone/);
  });
});

describe("packSchema", () => {
  const entry = (templateId: string, showWhen: string | null) => ({
    templateId,
    showWhen,
    checked: true,
    reason: "原因",
  });
  const valid = {
    id: "commuter",
    name: "通勤族",
    summary: "適合每天騎車的人。",
    questions: [{ id: "scooter", text: "你有機車嗎？" }],
    templates: [entry("income-tax", null), entry("rent", "scooter")],
  };

  it("accepts a valid pack", () => {
    expect(packSchema.safeParse(valid).error).toBeUndefined();
  });

  it.each([
    [
      "a condition on a question that is not asked",
      { templates: [...valid.templates, entry("passport", "boat")] },
      '"boat"',
    ],
    [
      "a question that changes nothing",
      { templates: [entry("income-tax", null)] },
      '"scooter"',
    ],
    [
      "a template listed twice",
      { templates: [...valid.templates, entry("rent", null)] },
      '"rent" is listed twice',
    ],
    [
      "a question listed twice",
      { questions: [...valid.questions, ...valid.questions] },
      '"scooter" is listed twice',
    ],
  ])("rejects %s", (_, change, message) => {
    const { error } = packSchema.safeParse({ ...valid, ...change });
    expect(error?.issues).toHaveLength(1);
    expect(error?.issues[0]?.message).toContain(message);
  });
});
