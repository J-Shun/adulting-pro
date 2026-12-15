import { describe, expect, it } from "vitest";

import {
  checkedTemplateIds,
  confirmList,
  flowReducer,
  type FlowAction,
  type FlowState,
} from "./pack-flow";
import { PACKS } from "./packs";
import type { Pack } from "./schema";

const starter = PACKS.find(({ id }) => id === "starter")!;
const BATCH_ID = "5f0c8a4e-2b7d-4c3e-9a1f-2b6d8e0c5a7b";

const run = (actions: FlowAction[], from: FlowState = { step: "choose" }) =>
  actions.reduce(flowReducer, from);

const start: FlowAction = {
  type: "start_pack",
  pack: starter,
  batchId: BATCH_ID,
};
const yes: FlowAction = { type: "answer", value: true };
const no: FlowAction = { type: "answer", value: false };
const skip: FlowAction = { type: "answer", value: null };
const back: FlowAction = { type: "back" };
const toggle = (templateId: string): FlowAction => ({
  type: "toggle",
  templateId,
});

function confirmed(state: FlowState) {
  if (state.step !== "confirm") throw new Error(`At "${state.step}"`);
  return state;
}

describe("flowReducer", () => {
  it("asks the questions in order, then confirms", () => {
    const states = [start, yes, no, skip, yes].map((_, count, all) =>
      run(all.slice(0, count + 1)),
    );

    expect(states.map((state) => state.step)).toEqual([
      "question",
      "question",
      "question",
      "question",
      "confirm",
    ]);
    expect(
      states.slice(0, 4).map((state) => "index" in state && state.index),
    ).toEqual([0, 1, 2, 3]);
    expect(confirmed(states[4]!).answers).toEqual({
      renting: true,
      car: false,
      scooter: null,
      pet: true,
    });
  });

  it("goes back one question, and from the confirmation to the last one", () => {
    expect(run([start, yes, back])).toMatchObject({
      step: "question",
      index: 0,
      answers: { renting: true },
    });
    expect(run([start, yes, yes, yes, yes, back])).toMatchObject({
      step: "question",
      index: 3,
    });
  });

  it("stays on the first question when going back", () => {
    const first = run([start]);
    expect(flowReducer(first, back)).toBe(first);
  });

  it("keeps the batch id for the whole run", () => {
    const state = run([start, yes, yes, yes, yes, back, no]);
    expect(confirmed(state).batchId).toBe(BATCH_ID);
  });

  it("starts the confirmation with the pack's checks", () => {
    const state = confirmed(run([start, no, no, no, no]));

    expect(checkedTemplateIds(state)).toEqual(
      confirmList(state)
        .filter(({ checked }) => checked)
        .map(({ template }) => template.id),
    );
    expect(checkedTemplateIds(state)).toContain("income-tax");
    expect(checkedTemplateIds(state)).not.toContain("water-filter");
  });

  it("toggles a template on the confirmation screen", () => {
    const state = run([start, no, no, no, no, toggle("income-tax")]);
    expect(checkedTemplateIds(confirmed(state))).not.toContain("income-tax");

    const again = flowReducer(state, toggle("income-tax"));
    expect(checkedTemplateIds(confirmed(again))).toContain("income-tax");
  });

  it("keeps the user's checks when an answer changes", () => {
    const state = run([
      start,
      no,
      no,
      no,
      no,
      toggle("water-filter"),
      back,
      yes, // pet: adds the pet checkup, unchecked as the pack says
    ]);

    const ids = checkedTemplateIds(confirmed(state));
    expect(ids).toContain("water-filter");
    expect(
      confirmList(confirmed(state)).map(({ template }) => template.id),
    ).toContain("pet-checkup");
    expect(ids).not.toContain("pet-checkup");
  });

  it("ignores actions that do not fit the current step", () => {
    const choose: FlowState = { step: "choose" };
    for (const action of [yes, back, toggle("income-tax")]) {
      expect(flowReducer(choose, action)).toBe(choose);
    }
    const question = run([start]);
    expect(flowReducer(question, toggle("income-tax"))).toBe(question);
    const confirm = run([start, no, no, no, no]);
    expect(flowReducer(confirm, yes)).toBe(confirm);
    expect(flowReducer(confirm, toggle("pet-checkup"))).toBe(confirm);
  });

  it("goes straight to the confirmation for a pack without questions", () => {
    const pack: Pack = {
      id: "commuter",
      name: "通勤族",
      summary: "每天通勤的人",
      questions: [],
      templates: [
        {
          templateId: "scooter-maintenance",
          showWhen: null,
          checked: true,
          reason: "常騎車",
        },
      ],
    };
    const state = run([{ type: "start_pack", pack, batchId: BATCH_ID }]);

    expect(checkedTemplateIds(confirmed(state))).toEqual([
      "scooter-maintenance",
    ]);
    expect(flowReducer(state, back)).toBe(state);
  });
});
