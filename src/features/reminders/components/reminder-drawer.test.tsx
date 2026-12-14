// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import type { ApiErrorBody } from "@/lib/api/http";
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
  renderWithQuery(<RemindersView leadDaysDefault={7} />);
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
  it("says where a reminder went that the filter hides", async () => {
    const state = serveReminders();
    const dialog = await openNewForm();

    await userEvent.type(screen.getByLabelText("名稱（必填）"), "洗冷氣");
    await save();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(state.bodies).toEqual([
      expect.objectContaining({ title: "洗冷氣", nextDueDate: null }),
    ]);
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
      emailEnabled: true,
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
    api.use(
      http.post("/api/reminders", async () => {
        calls++;
        await delay(50);
        return HttpResponse.json({ item: reminderDto() }, { status: 201 });
      }),
    );
    const dialog = await openNewForm();
    await userEvent.type(screen.getByLabelText("名稱（必填）"), "繳房租");
    await save();

    expect(screen.getByRole("button", { name: "儲存中…" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(dialog).toBeInTheDocument();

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
