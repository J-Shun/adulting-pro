// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import type { ApiErrorBody } from "@/lib/api/http";
import { reminderDto } from "@/test/api/test-reminder-dto";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { CreateBatchInput } from "../batch";
import type { Pack } from "../schema";
import { TemplatesDialog, type TemplatesEntry } from "./templates-dialog";

// A second pack, as a new content file would add it (US-24-AC4). Hoisted
// with vi.mock below, which runs before the imports.
const commuter = vi.hoisted((): Pack => ({
  id: "commuter",
  name: "通勤族",
  summary: "每天騎車上班的人。",
  questions: [{ id: "scooter", text: "你騎機車通勤嗎？" }],
  templates: [
    {
      templateId: "scooter-maintenance",
      showWhen: "scooter",
      checked: true,
      reason: "天天騎，更要定期保養。",
    },
    {
      templateId: "emergency-kit",
      showWhen: null,
      checked: false,
      reason: "路上出事時用得到。",
    },
  ],
}));

vi.mock("../packs", async (importOriginal) => {
  const original = await importOriginal<typeof import("../packs")>();
  return { ...original, PACKS: [...original.PACKS, commuter] };
});

const api = mockApi();

/** Answers the batch API, and keeps what it was sent. */
function serveBatches(answer?: () => Promise<Response> | Response) {
  const bodies: CreateBatchInput[] = [];
  api.use(
    http.get("/api/reminders", () => HttpResponse.json({ items: [] })),
    http.post("/api/template-batches", async ({ request }) => {
      const body = (await request.json()) as CreateBatchInput;
      bodies.push(body);
      if (answer) return answer();
      const items = body.templateIds.map((id) => reminderDto({ title: id }));
      return HttpResponse.json({ items }, { status: 201 });
    }),
  );
  return bodies;
}

/** Like serveBatches, but holds every answer back until release(). */
function holdBatches() {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const bodies = serveBatches(async () => {
    await held;
    return HttpResponse.json({ items: [] }, { status: 201 });
  });
  return { bodies, release };
}

function apiError(status: number, error: ApiErrorBody["error"]) {
  return HttpResponse.json<ApiErrorBody>({ error }, { status });
}

function renderDialog(entry: TemplatesEntry = "starter") {
  const props = {
    onClose: vi.fn(),
    onCreated: vi.fn(),
    onPickTemplate: vi.fn(),
    onReturnFocus: vi.fn(),
  };
  renderWithQuery(
    <TemplatesDialog open session={1} entry={entry} {...props} />,
  );
  return props;
}

const click = (name: string | RegExp) =>
  userEvent.click(screen.getByRole("button", { name }));

/** Answers the Starter Pack's 4 questions: renting, car, scooter, pet. */
async function answer(...answers: ("是" | "否" | "跳過")[]) {
  for (const choice of answers) await click(choice);
}

const checkboxes = () => screen.queryAllByRole("checkbox");
const checkedNames = () =>
  checkboxes()
    .filter((box) => (box as HTMLInputElement).checked)
    .map((box) => box.getAttribute("aria-labelledby"))
    .map((id) => document.getElementById(id!)?.textContent);

describe("TemplatesDialog questions", () => {
  it("US-10-AC1 asks 4 yes/no questions one at a time, each skippable, and closing creates nothing", async () => {
    const bodies = serveBatches();
    const props = renderDialog();

    const heading = () => screen.getByRole("heading", { level: 3 });
    expect(heading()).toHaveAccessibleName("第 1 題，共 4 題你目前租屋嗎？");
    // Seen as "1/4"; read out in words.
    expect(within(heading()).getByText("1/4")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(
      screen.queryByRole("button", { name: "上一題" }),
    ).not.toBeInTheDocument();

    await click("是");
    expect(heading()).toHaveAccessibleName("第 2 題，共 4 題你有汽車嗎？");
    expect(heading()).toHaveFocus();

    await click("跳過");
    expect(heading()).toHaveAccessibleName("第 3 題，共 4 題你有機車嗎？");

    await click("上一題");
    expect(heading()).toHaveAccessibleName("第 2 題，共 4 題你有汽車嗎？");

    await answer("否", "否");
    expect(heading()).toHaveAccessibleName("第 4 題，共 4 題你有養寵物嗎？");

    await userEvent.keyboard("{Escape}");
    expect(props.onClose).toHaveBeenCalled();
    expect(bodies).toEqual([]);
  });

  it("US-10-AC4 sends only the checked templates, never the answers", async () => {
    const bodies = serveBatches();
    const props = renderDialog();

    await answer("是", "否", "跳過", "否");
    await click("確認建立");

    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    expect(bodies).toHaveLength(1);
    expect(Object.keys(bodies[0]!).toSorted()).toEqual([
      "batchId",
      "templateIds",
    ]);
    expect(bodies[0]!.templateIds).toContain("rent");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe("TemplatesDialog confirmation", () => {
  it("US-11-AC1 offers only checkboxes, without date or interval fields", async () => {
    serveBatches();
    renderDialog();
    await answer("是", "是", "是", "是");

    const dialog = screen.getByRole("dialog");
    expect(checkboxes()).toHaveLength(16);
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("spinbutton")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    expect(dialog.querySelectorAll("input:not([type=checkbox])")).toHaveLength(
      0,
    );
  });

  it("US-11-AC2 explains the three kinds and tags every template", async () => {
    serveBatches();
    renderDialog();
    await answer("否", "否", "否", "否");

    const terms = screen.getAllByRole("term").map((term) => term.textContent);
    expect(terms).toEqual(["已設定好", "只差日期", "需自行設定"]);
    expect(screen.getByText(/報稅這類固定事項/)).toBeInTheDocument();

    const tax = screen.getByRole("checkbox", {
      name: "確認當年度綜所稅申報資訊",
    });
    expect(tax).toHaveAccessibleDescription(
      "已設定好 一年一次，錯過申報期間可能被罰。",
    );
    expect(
      screen.getByRole("checkbox", { name: "護照效期" }),
    ).toHaveAccessibleDescription(/^只差日期/);
    expect(
      screen.getByRole("checkbox", { name: "保費繳納" }),
    ).toHaveAccessibleDescription(/^需自行設定/);
  });

  it("counts the checked templates and creates them in the screen's order", async () => {
    const bodies = serveBatches();
    const props = renderDialog();
    await answer("否", "否", "否", "否");

    expect(screen.getByText("已選 6 項")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "濾水器濾芯更換" }),
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "保費繳納" }));
    expect(screen.getByText("已選 6 項")).toBeInTheDocument();

    await click("確認建立");

    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    expect(bodies[0]!.templateIds).toEqual([
      "income-tax",
      "passport",
      "credit-card",
      "health-checkup",
      "dental-cleaning",
      "water-filter",
    ]);
    expect(props.onCreated.mock.calls[0]![0]).toHaveLength(6);
  });

  it("cannot create nothing", async () => {
    serveBatches();
    renderDialog();
    await answer("否", "否", "否", "否");

    for (const name of checkedNames()) {
      await userEvent.click(screen.getByRole("checkbox", { name: name! }));
    }

    expect(screen.getByText("已選 0 項")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "確認建立" })).toBeDisabled();
  });
});

describe("TemplatesDialog sending", () => {
  it("US-12-AC1 sends one batch when 確認建立 is clicked twice quickly", async () => {
    const { bodies, release } = holdBatches();
    const props = renderDialog();
    await answer("否", "否", "否", "否");

    await userEvent.dblClick(screen.getByRole("button", { name: "確認建立" }));

    expect(screen.getByRole("button", { name: "建立中…" })).toBeDisabled();
    release();
    await waitFor(() => expect(props.onCreated).toHaveBeenCalledTimes(1));
    expect(bodies).toHaveLength(1);
  });

  it("cannot be closed while the batch is on its way", async () => {
    const { release } = holdBatches();
    const props = renderDialog();
    await answer("否", "否", "否", "否");

    await click("確認建立");
    await userEvent.keyboard("{Escape}");

    expect(props.onClose).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
  });

  it("keeps the checks after a failure, and retries with the same key", async () => {
    let fail = true;
    const bodies = serveBatches(() => {
      if (fail) return HttpResponse.error();
      return HttpResponse.json({ items: [] }, { status: 201 });
    });
    const props = renderDialog();
    await answer("否", "否", "否", "否");
    await userEvent.click(
      screen.getByRole("checkbox", { name: "濾水器濾芯更換" }),
    );

    await click("確認建立");

    expect(await screen.findByRole("alert")).toHaveTextContent("連線失敗");
    expect(screen.getByText("已選 7 項")).toBeInTheDocument();
    expect(props.onCreated).not.toHaveBeenCalled();

    // Changing the selection after a failure keeps the key too: the failed
    // attempt may have gone through.
    await userEvent.click(
      screen.getByRole("checkbox", { name: "濾水器濾芯更換" }),
    );
    fail = false;
    await click("確認建立");

    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    expect(bodies.map(({ batchId }) => batchId)).toEqual([
      bodies[0]!.batchId,
      bodies[0]!.batchId,
    ]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says a batch was already created, and offers to look at it", async () => {
    serveBatches(() =>
      apiError(409, {
        code: "conflict",
        message:
          "剛才已經建立過一批提醒，這次的勾選沒有建立。請先到提醒清單確認",
      }),
    );
    const props = renderDialog();
    await answer("否", "否", "否", "否");

    await click("確認建立");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "剛才已經建立過一批提醒",
    );
    await click("查看提醒");
    expect(props.onClose).toHaveBeenCalled();
  });
});

describe("TemplatesDialog packs", () => {
  it("US-24-AC4 runs a pack that only a content file adds", async () => {
    const bodies = serveBatches();
    renderDialog("choose");

    await click(/通勤族/);
    expect(screen.getByRole("heading", { level: 3 })).toHaveAccessibleName(
      "第 1 題，共 1 題你騎機車通勤嗎？",
    );
    await click("是");

    expect(checkedNames()).toEqual(["機車保養"]);
    expect(checkboxes()).toHaveLength(2);
    await click("確認建立");

    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]!.templateIds).toEqual(["scooter-maintenance"]);
  });

  it("hands a single template to the new reminder form", async () => {
    serveBatches();
    const props = renderDialog("choose");

    await click(/護照效期/);

    expect(props.onPickTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "passport" }),
    );
  });

  it("passes axe at each step", async () => {
    serveBatches();
    renderDialog("choose");
    await expectNoSeriousA11yIssues();

    await click(/Starter Pack/);
    await expectNoSeriousA11yIssues();

    await answer("是", "是", "是", "是");
    await screen.findByRole("button", { name: "確認建立" });
    await expectNoSeriousA11yIssues();
  });
});
