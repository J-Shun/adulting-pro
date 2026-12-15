// The steps of the template dialog as data, without any UI: welcome, the
// choice between packs and single templates, a pack's questions and its
// confirmation screen. Kept in the browser only; the answers never leave it
// (US-10-AC4).
import {
  suggestTemplates,
  type PackAnswers,
  type TemplateSuggestion,
} from "./packs";
import type { Pack } from "./schema";

export interface PackRun {
  pack: Pack;
  /**
   * The idempotency key of the batch. One per run of the pack, kept through
   * going back and retrying: an attempt that seemed to fail may have gone
   * through (src/features/templates/batch.ts).
   */
  batchId: string;
  answers: PackAnswers;
  /**
   * What the user has checked or unchecked, by template id. A template not
   * in here starts as the pack says. Kept when the answers change, so going
   * back to a question does not undo the user's choices.
   */
  checked: Readonly<Record<string, boolean>>;
}

export type FlowState =
  | { step: "welcome" }
  | { step: "choose" }
  | ({ step: "question"; index: number } & PackRun)
  | ({ step: "confirm" } & PackRun);

export type FlowAction =
  | { type: "start_pack"; pack: Pack; batchId: string }
  /** Yes, no, or null to skip. Moves to the next question. */
  | { type: "answer"; value: boolean | null }
  /** To the previous question. */
  | { type: "back" }
  | { type: "toggle"; templateId: string };

export function flowReducer(state: FlowState, action: FlowAction): FlowState {
  switch (action.type) {
    case "start_pack": {
      const run: PackRun = {
        pack: action.pack,
        batchId: action.batchId,
        answers: {},
        checked: {},
      };
      // A pack may have no questions: then it lists all its templates.
      return action.pack.questions.length > 0
        ? { ...run, step: "question", index: 0 }
        : { ...run, step: "confirm" };
    }

    case "answer": {
      if (state.step !== "question") return state;
      const { index, ...run } = state;
      const question = run.pack.questions[index];
      if (!question) return state;
      const answers = { ...run.answers, [question.id]: action.value };
      return index + 1 < run.pack.questions.length
        ? { ...state, answers, index: index + 1 }
        : { ...run, step: "confirm", answers };
    }

    case "back": {
      if (state.step === "question") {
        return state.index === 0 ? state : { ...state, index: state.index - 1 };
      }
      if (state.step === "confirm") {
        const last = state.pack.questions.length - 1;
        // A pack without questions has nothing to go back to.
        return last < 0 ? state : { ...state, step: "question", index: last };
      }
      return state;
    }

    case "toggle": {
      if (state.step !== "confirm") return state;
      const current = confirmList(state).find(
        ({ template }) => template.id === action.templateId,
      );
      if (!current) return state;
      return {
        ...state,
        checked: { ...state.checked, [action.templateId]: !current.checked },
      };
    }
  }
}

/**
 * The templates on the confirmation screen, each checked as the user left it
 * or else as the pack suggests.
 */
export function confirmList(run: PackRun): TemplateSuggestion[] {
  return suggestTemplates(run.pack, run.answers).map((suggestion) => ({
    ...suggestion,
    checked: run.checked[suggestion.template.id] ?? suggestion.checked,
  }));
}

/** The ids to send, in the order of the confirmation screen. */
export function checkedTemplateIds(run: PackRun): string[] {
  return confirmList(run)
    .filter(({ checked }) => checked)
    .map(({ template }) => template.id);
}
