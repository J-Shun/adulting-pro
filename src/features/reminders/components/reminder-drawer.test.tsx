// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import type { ApiErrorBody } from "@/lib/api/http";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { reminderDto } from "@/test/api/test-reminder-dto";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { ReminderDto } from "../types";
import { RemindersView } from "./reminders-view";

const api = mockApi();

// A small stand-in for the API: what is saved shows up in the next list.
function serveReminders(initial: ReminderDto[] = []) {
  const state = { items: initial, bodies: [] as unknown[] };
  api.use(
    http.get("/api/reminders", () => HttpResponse.json({ items: state.items })),
    http.get("/api/reminders/:id/logs", () =>
      HttpResponse.json({ logs: [], canUndo: false }),
    ),
    http.post("/api/reminders", async ({ request }) => {
      const body = (await request.json()) as Partial<ReminderDto>;
      state.bodies.push(body);
      const item = reminderDto({ ...body, status: { status: "needs_setup" } });
      state.items = [...state.items, item];
      return HttpResponse.json({ item }, { status: 201 });
    }),
  );
  return state;
}

function apiError(
  status: number,
  error: ApiErrorBody["error"],
): HttpResponse<ApiErrorBody> {
  return HttpResponse.json({ error }, { status });
}

async function openNewForm() {
  renderWithQuery(<RemindersView />);
  await userEvent.click(
    await screen.findByRole("button", { name: "新增提醒" }),
  );
  return screen.getByRole("dialog", { name: "新增提醒" });
}

const save = () =>
  userEvent.click(screen.getByRole("button", { name: "儲存" }));

describe("drawer focus", () => {
  it("moves focus in, and back to the button on Esc", async () => {
    serveReminders();
    const dialog = await openNewForm();

    expect(within(dialog).getByLabelText("名稱（必填）")).toHaveFocus();

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "新增提醒" })).toHaveFocus(),
    );
  });

  it("keeps Tab inside the drawer", async () => {
    serveReminders();
    const dialog = await openNewForm();

    for (let i = 0; i < 15; i++) {
      await userEvent.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("starts with an empty form each time", async () => {
    serveReminders();
    const dialog = await openNewForm();
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "草稿");
    await userEvent.click(screen.getByRole("button", { name: "取消" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "新增提醒" }));

    expect(screen.getByLabelText("名稱（必填）")).toHaveValue("");
  });

  it("keeps what was typed when the layout changes", async () => {
    const media = Object.assign(new EventTarget(), { matches: false });
    vi.spyOn(window, "matchMedia").mockReturnValue(
      media as unknown as MediaQueryList,
    );
    serveReminders();
    const dialog = await openNewForm();
    expect(dialog).toHaveAttribute("data-side", "bottom");
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "換護照");

    media.matches = true;
    media.dispatchEvent(new Event("change"));

    await waitFor(() => expect(dialog).toHaveAttribute("data-side", "right"));
    expect(screen.getByLabelText("名稱（必填）")).toHaveValue("換護照");
    vi.restoreAllMocks();
  });
});

describe("creating a reminder", () => {
  it("shows a reminder without a date under 待設定", async () => {
    const state = serveReminders();
    const dialog = await openNewForm();

    await userEvent.type(screen.getByLabelText("名稱（必填）"), "洗冷氣");
    await save();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(state.bodies).toEqual([
      expect.objectContaining({ title: "洗冷氣", nextDueDate: null }),
    ]);
    const group = await screen.findByRole("region", { name: "待設定 1 項" });
    expect(within(group).getByText("洗冷氣")).toBeInTheDocument();
    expect(screen.queryByText(/已儲存/)).not.toBeInTheDocument();
  });

  it("says where a reminder went that the filter hides", async () => {
    serveReminders([
      reminderDto({ status: { status: "overdue", daysOverdue: 1 } }),
    ]);
    renderWithQuery(<RemindersView />);
    await userEvent.selectOptions(await screen.findByLabelText("狀態"), "逾期");
    await userEvent.click(screen.getByRole("button", { name: "新增提醒" }));
    const dialog = screen.getByRole("dialog", { name: "新增提醒" });

    await userEvent.type(screen.getByLabelText("名稱（必填）"), "洗冷氣");
    await save();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(
      await screen.findByText("已儲存「洗冷氣」，不在目前的篩選中。"),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "查看" }));

    expect(screen.getByRole("listitem")).toHaveTextContent("洗冷氣");
    expect(screen.getByLabelText("狀態")).toHaveDisplayValue("待設定");
    expect(screen.queryByText(/已儲存/)).not.toBeInTheDocument();
  });

  it("sends a recurring reminder with its schedule", async () => {
    const state = serveReminders();
    await openNewForm();

    await userEvent.type(screen.getByLabelText("名稱（必填）"), "保費");
    await userEvent.click(screen.getByLabelText("週期"));
    await userEvent.type(screen.getByLabelText("每隔"), "6");
    await userEvent.type(screen.getByLabelText("下一次到期日"), "2026-06-30");
    await userEvent.selectOptions(screen.getByLabelText("提前提醒"), "2 週");
    await save();

    await waitFor(() => expect(state.bodies).toHaveLength(1));
    expect(state.bodies[0]).toEqual({
      title: "保費",
      category: null,
      note: null,
      kind: "recurring",
      recurrenceMode: "fixed_due_date",
      intervalValue: 6,
      intervalUnit: "month",
      nextDueDate: "2026-06-30",
      leadDays: 14,
      digestEnabled: true,
    });
  });

  it("shows errors below their fields and focuses the first on screen", async () => {
    const state = serveReminders();
    await openNewForm();
    await userEvent.click(screen.getByLabelText("週期"));
    await userEvent.type(screen.getByLabelText("每隔"), "25");

    await save();

    const title = screen.getByLabelText("名稱（必填）");
    await waitFor(() => expect(title).toHaveFocus());
    expect(title).toHaveAccessibleDescription("請輸入名稱");
    expect(screen.getByLabelText("每隔")).toHaveAccessibleDescription(
      "每 N 個月的 N 需介於 1–24",
    );
    expect(state.bodies).toEqual([]);
  });

  it("does not save a half-typed date as no date", async () => {
    const state = serveReminders();
    await openNewForm();
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "換護照");
    const date = screen.getByLabelText("下一次到期日");
    // jsdom never reports badInput for dates; browsers do.
    Object.defineProperty(date, "validity", { value: { badInput: true } });

    await save();

    await waitFor(() => expect(date).toHaveFocus());
    expect(date).toBeInvalid();
    expect(state.bodies).toEqual([]);
  });

  it("blocks a second submit and closing while saving", async () => {
    serveReminders();
    let calls = 0;
    const answer = Promise.withResolvers<void>();
    api.use(
      http.post("/api/reminders", async () => {
        calls++;
        await answer.promise;
        return HttpResponse.json({ item: reminderDto() }, { status: 201 });
      }),
    );
    const dialog = await openNewForm();
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "繳房租");
    await save();

    expect(screen.getByRole("button", { name: "儲存中…" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(dialog).toBeInTheDocument();

    answer.resolve();
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(calls).toBe(1);
  });
});

describe("server errors", () => {
  it("shows a 422 below the field, focuses it and keeps the input", async () => {
    serveReminders();
    api.use(
      http.post("/api/reminders", () =>
        apiError(422, {
          code: "validation_failed",
          message: "輸入內容有誤",
          fieldErrors: { note: ["備註有誤"], category: ["分類有誤"] },
          formErrors: [],
        }),
      ),
    );
    await openNewForm();
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "繳房租");
    await save();

    // First on screen, though the server listed the note first.
    const category = screen.getByLabelText("分類");
    await waitFor(() => expect(category).toHaveFocus());
    expect(category).toHaveAccessibleDescription("分類有誤");
    expect(screen.getByLabelText("備註")).toHaveAccessibleDescription(
      "備註有誤",
    );
    expect(screen.getByLabelText("名稱（必填）")).toHaveValue("繳房租");
  });

  it("shows an error about a field that is not on screen", async () => {
    serveReminders();
    api.use(
      http.post("/api/reminders", () =>
        apiError(422, {
          code: "validation_failed",
          message: "輸入內容有誤",
          fieldErrors: { intervalValue: ["單次項目不能設定週期"] },
        }),
      ),
    );
    await openNewForm();
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "繳房租");
    await save();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("單次項目不能設定週期");
    await waitFor(() => expect(alert).toHaveFocus());
  });

  it("keeps the form when the connection fails, and can save again", async () => {
    const state = serveReminders();
    const { items } = state;
    api.use(
      http.post("/api/reminders", () => HttpResponse.error(), { once: true }),
    );
    const dialog = await openNewForm();
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "繳房租");
    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent("連線失敗");
    expect(screen.getByLabelText("名稱（必填）")).toHaveValue("繳房租");

    await save();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(state.items).toHaveLength(items.length + 1);
  });
});

describe("editing a reminder", () => {
  const rent = reminderDto({
    title: "繳房租",
    note: "匯款",
    nextDueDate: "2026-03-01",
    status: { status: "overdue", daysOverdue: 3 },
  });

  function servePatch(answer: (patch: Partial<ReminderDto>) => ReminderDto) {
    const state = serveReminders([rent]);
    api.use(
      http.patch(`/api/reminders/${rent.id}`, async ({ request }) => {
        const patch = (await request.json()) as Partial<ReminderDto>;
        state.bodies.push(patch);
        const item = answer(patch);
        state.items = [item];
        return HttpResponse.json({ item });
      }),
    );
    return state;
  }

  async function openEditForm() {
    renderWithQuery(<RemindersView />);
    await userEvent.click(
      await screen.findByRole("button", { name: "編輯「繳房租」" }),
    );
    return screen.getByRole("dialog", { name: "編輯提醒" });
  }

  it("fills in the form, sends only the change and returns the focus", async () => {
    const state = servePatch((patch) => ({ ...rent, ...patch }));
    const dialog = await openEditForm();
    expect(screen.getByLabelText("名稱（必填）")).toHaveValue("繳房租");
    expect(screen.getByLabelText("下一次到期日")).toHaveValue("2026-03-01");

    await userEvent.type(screen.getByLabelText("備註"), "給房東");
    await save();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(state.bodies).toEqual([{ note: "匯款給房東" }]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "編輯「繳房租」" }),
      ).toHaveFocus(),
    );
    expect(screen.queryByText(/已儲存/)).not.toBeInTheDocument();
  });

  it("follows a reminder that moves to another group with the focus", async () => {
    servePatch((patch) => ({
      ...rent,
      ...patch,
      status: { status: "normal", daysLeft: 99 },
    }));
    const dialog = await openEditForm();
    const date = screen.getByLabelText("下一次到期日");
    await userEvent.clear(date);
    await userEvent.type(date, "2026-06-30");
    await save();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    const group = screen.getByRole("region", { name: "正常 1 項" });
    await waitFor(() =>
      expect(
        within(group).getByRole("button", { name: "編輯「繳房租」" }),
      ).toHaveFocus(),
    );
  });

  it("finds another place for the focus when the row is filtered out", async () => {
    servePatch((patch) => ({
      ...rent,
      ...patch,
      status: { status: "normal", daysLeft: 99 },
    }));
    renderWithQuery(<RemindersView />);
    await userEvent.selectOptions(await screen.findByLabelText("狀態"), "逾期");
    await userEvent.click(
      screen.getByRole("button", { name: "編輯「繳房租」" }),
    );
    const dialog = screen.getByRole("dialog", { name: "編輯提醒" });
    const date = screen.getByLabelText("下一次到期日");
    await userEvent.clear(date);
    await userEvent.type(date, "2026-06-30");
    await save();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.getByText(/已儲存「繳房租」/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "新增提醒" })).toHaveFocus(),
    );
  });

  it("explains a 409 and keeps the form", async () => {
    const message = "這個項目已完成，請先重新開啟，再改成週期提醒";
    serveReminders([rent]);
    api.use(
      http.patch(`/api/reminders/${rent.id}`, () =>
        apiError(409, { code: "conflict", message }),
      ),
    );
    await openEditForm();
    await userEvent.click(screen.getByLabelText("單次"));
    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("單次")).toBeChecked();
  });
});

describe("last completed on", () => {
  async function openCompletionBasedForm() {
    const state = serveReminders();
    await openNewForm();
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "洗冷氣濾網");
    await userEvent.click(screen.getByLabelText("週期"));
    await userEvent.click(screen.getByLabelText("依實際完成日推算"));
    await userEvent.click(screen.getByLabelText("改填上次完成日，自動換算"));
    return state;
  }

  it("US-04-AC3 shows the next due date while filling in the last completion", async () => {
    const state = await openCompletionBasedForm();

    await userEvent.type(screen.getByLabelText("每隔"), "3");
    await userEvent.type(screen.getByLabelText("上次完成日"), "2026-04-10");
    expect(
      screen.getByText("下一次到期日：2026/07/10（五）"),
    ).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("單位"), "週");
    expect(
      screen.getByText("下一次到期日：2026/05/01（五）"),
    ).toBeInTheDocument();

    // The API only ever receives the result.
    await save();
    await waitFor(() => expect(state.bodies).toHaveLength(1));
    expect(state.bodies[0]).toMatchObject({ nextDueDate: "2026-05-01" });
    expect(state.bodies[0]).not.toHaveProperty("lastCompletedOn");
  });

  it("is offered only when counting from the completion date", async () => {
    await openCompletionBasedForm();

    await userEvent.click(screen.getByLabelText("依原到期日推算"));

    expect(screen.queryByLabelText("上次完成日")).not.toBeInTheDocument();
    expect(screen.getByLabelText("下一次到期日")).toBeInTheDocument();
  });

  it("asks for the interval instead of dropping the date", async () => {
    const state = await openCompletionBasedForm();
    await userEvent.type(screen.getByLabelText("上次完成日"), "2026-04-10");
    await save();

    const interval = screen.getByLabelText("每隔");
    await waitFor(() => expect(interval).toHaveFocus());
    expect(interval).toHaveAccessibleDescription(
      "請先填週期，才能用上次完成日換算",
    );
    expect(state.bodies).toEqual([]);
  });

  it("puts the server's due date error on the field in use", async () => {
    await openCompletionBasedForm();
    api.use(
      http.post("/api/reminders", () =>
        apiError(422, {
          code: "validation_failed",
          message: "輸入內容有誤",
          fieldErrors: { nextDueDate: ["日期有誤"] },
        }),
      ),
    );
    await userEvent.type(screen.getByLabelText("每隔"), "3");
    await userEvent.type(screen.getByLabelText("上次完成日"), "2026-04-10");
    await save();

    await waitFor(() =>
      expect(screen.getByLabelText("上次完成日")).toHaveFocus(),
    );
    expect(screen.getByLabelText("上次完成日")).toHaveAccessibleDescription(
      "日期有誤",
    );
  });

  it("passes axe, empty and with errors", async () => {
    serveReminders();
    await openNewForm();
    await expectNoSeriousA11yIssues();

    await save();
    await waitFor(() =>
      expect(screen.getByLabelText("名稱（必填）")).toHaveFocus(),
    );
    await expectNoSeriousA11yIssues();
  });
});
