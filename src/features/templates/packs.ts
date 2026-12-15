// Template packs (src/content/packs): a set of templates for one way of
// living, with questions that narrow it down. Adding a pack takes a new file
// and no code (US-24-AC4).
import { loadContent } from "./load";
import { packSchema, type Pack, type Template } from "./schema";
import { findTemplate } from "./templates";

export const PACKS: readonly Pack[] = loadContent(
  packSchema,
  import.meta.glob("../../content/packs/*.json", {
    eager: true,
    import: "default",
  }),
);

/** The Starter Pack: the one pack the welcome dialog and empty list offer. */
export const STARTER_PACK_ID = "starter";

export function findPack(id: string): Pack | undefined {
  return PACKS.find((pack) => pack.id === id);
}

/**
 * Answers by question id. A skipped question is null or missing. They stay
 * in the browser and are never sent to the server (US-10-AC4).
 */
export type PackAnswers = Readonly<Record<string, boolean | null>>;

export interface TemplateSuggestion {
  template: Template;
  reason: string;
  /** Whether it starts out checked. */
  checked: boolean;
}

/**
 * The templates to list on the confirmation screen, in the pack's order. A
 * template tied to a question appears only when the answer is "yes".
 */
export function suggestTemplates(
  pack: Pack,
  answers: PackAnswers,
): TemplateSuggestion[] {
  return pack.templates
    .filter(({ showWhen }) => showWhen === null || answers[showWhen] === true)
    .map(({ templateId, reason, checked }) => {
      const template = findTemplate(templateId);
      if (!template) {
        throw new Error(`Pack "${pack.id}": no template "${templateId}"`);
      }
      return { template, reason, checked };
    });
}
