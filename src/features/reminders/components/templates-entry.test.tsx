// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import type { SettingsResponse } from "@/features/account/types";
import type { CreateBatchInput } from "@/features/templates/batch";
import { findPack } from "@/features/templates/packs";
import { findTemplate } from "@/features/templates/templates";
import { templateToReminder } from "@/features/templates/to-reminder";
import { todayInTaipei } from "@/lib/date";
import { reminderDto } from "@/test/api/test-reminder-dto";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { ReminderDto } from "../types";
import { RemindersView } from "./reminders-view";

const api = mockApi();

// A small stand-in for the API: what is created shows up in the next list.
function serveReminders(initial: ReminderDto[] = []) {
  const state = {
    items: initial,
    created: [] as unknown[],
    batches: [] as CreateBatchInput[],
  };
  api.use(
    http.get("/api/reminders", () => HttpResponse.json({ items: state.items })),
    http.post("/api/reminders", async ({ request }) => {
      const body = (await request.json()) as Partial<ReminderDto>;
      state.created.push(body);
      const item = reminderDto({ ...body, status: { status: "needs_setup" } });
      state.items = [...state.items, item];
      return HttpResponse.json({ item }, { status: 201 });
    }),
    http.post("/api/template-batches", async ({ request }) => {
      const body = (await request.json()) as CreateBatchInput;
      state.batches.push(body);
      // Tax filing is ready to go; the rest lack a date or an interval.
      const items = body.templateIds.map((id) =>
        reminderDto({
          title: findTemplate(id)!.title,
          status:
            id === "income-tax"
              ? { status: "normal", daysLeft: 137 }
              : { status: "needs_setup" },
        }),
      );
      state.items = [...state.items, ...items];
      return HttpResponse.json({ items }, { status: 201 });
    }),
  );
  return state;
}

function serveSettings(line: SettingsResponse["line"]) {
  const settings: SettingsResponse = {
    name: "王小明",
    email: "ming@example.com",
    digestPaused: false,
    line,
    addFriendUrl: null,
    lastDigest: null,
  };
  api.use(http.get("/api/me/settings", () => HttpResponse.json(settings)));
}

async function openTemplates() {
  await userEvent.click(
    await screen.findByRole("button", { name: "使用模板" }),
  );
  return screen.getByRole("dialog", { name: "使用模板" });
}

const click = (name: string | RegExp) =>
  userEvent.click(screen.getByRole("button", { name }));

describe("使用模板", () => {
  it("US-24-AC1 opens a dialog with packs and single templates; the only pack is the Starter Pack", async () => {
    serveReminders();
    renderWithQuery(<RemindersView />);

    const dialog = await openTemplates();

    const packs = within(dialog).getByRole("region", { name: "模板包" });
    expect(
      within(packs)
        .getAllByRole("button")
        .map((button) => button.querySelector("span")?.textContent),
    ).toEqual(["台灣生活 Starter Pack"]);
    expect(within(packs).getByText("包含 16 個模板")).toBeInTheDocument();

    const single = within(dialog).getByRole("region", { name: "單一模板" });
    expect(within(single).getAllByRole("button")).toHaveLength(16);
    expect(
      within(single)
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "繳費與稅務",
      "證件與卡片",
      "租屋",
      "健康",
      "車輛",
      "寵物",
      "居家",
    ]);
  });

  it("US-24-AC2 starts the Starter Pack's questions from its card", async () => {
    serveReminders();
    renderWithQuery(<RemindersView />);
    const dialog = await openTemplates();

    await userEvent.click(
      within(dialog).getByRole("button", { name: /台灣生活 Starter Pack/ }),
    );

    expect(
      within(dialog).getByRole("heading", { level: 3 }),
    ).toHaveAccessibleName("第 1 題，共 4 題你目前租屋嗎？");
    expect(dialog).toHaveAccessibleName("台灣生活 Starter Pack");
  });

  it("US-24-AC3 opens the new reminder form prefilled from a template, and creates only on save", async () => {
    const api = serveReminders();
    renderWithQuery(<RemindersView />);

    await openTemplates();
    await click(/護照效期/);

    let form = screen.getByRole("dialog", { name: "新增提醒" });
    expect(within(form).getByLabelText("名稱（必填）")).toHaveValue("護照效期");
    expect(
      within(form).getByText("已帶入模板內容，按儲存才會建立。"),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "使用模板" })).toHaveFocus();
    expect(api.created).toEqual([]);

    await openTemplates();
    await click(/護照效期/);
    form = screen.getByRole("dialog", { name: "新增提醒" });
    await userEvent.click(within(form).getByRole("button", { name: "儲存" }));

    await waitFor(() => expect(api.created).toHaveLength(1));
    expect(api.created[0]).toEqual(
      templateToReminder(findTemplate("passport")!, todayInTaipei()),
    );
  });

  it("US-12-AC2 lists every template the answers allow, even ones already added", async () => {
    serveReminders([
      reminderDto({ title: "確認當年度綜所稅申報資訊" }),
      reminderDto({ title: "機車保養" }),
    ]);
    renderWithQuery(<RemindersView />);

    await openTemplates();
    await click(/台灣生活 Starter Pack/);
    for (let question = 0; question < 4; question++) await click("是");

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(16);
    expect(
      within(dialog).getByRole("checkbox", {
        name: "確認當年度綜所稅申報資訊",
      }),
    ).toBeChecked();
    // Checked as the pack says, not because it exists, and not marked.
    expect(
      within(dialog).getByRole("checkbox", { name: "機車保養" }),
    ).not.toBeChecked();
    const { reason } = findPack("starter")!.templates.find(
      ({ templateId }) => templateId === "scooter-maintenance",
    )!;
    expect(
      within(dialog).getByRole("checkbox", { name: "機車保養" }),
    ).toHaveAccessibleDescription(`需自行設定 ${reason}`);
  });

  it("closes after creating, says how many need setting up, and lists them", async () => {
    const api = serveReminders();
    serveSettings({ status: "unlinked" });
    renderWithQuery(<RemindersView />);

    await openTemplates();
    await click(/台灣生活 Starter Pack/);
    for (let question = 0; question < 4; question++) await click("否");
    await click("確認建立");

    expect(
      await screen.findByText("已建立 6 項，其中 5 項還需要設定"),
    ).toBeInTheDocument();
    // The digest goes through LINE; the hint below the action bar leads to
    // settings, and stays after the toast is gone.
    expect(
      screen.getByText(
        "每日摘要會透過 LINE 推送，到設定連結 LINE 後才會收到。",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("尚未連結 LINE，不會收到每日摘要"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(api.batches).toHaveLength(1);
    expect(
      await screen.findByRole("region", { name: "待設定 5 項" }),
    ).toBeInTheDocument();
    expect(screen.getByText("確認當年度綜所稅申報資訊")).toBeInTheDocument();
  });

  it("passes axe", async () => {
    serveReminders();
    renderWithQuery(<RemindersView />);
    await openTemplates();
    await expectNoSeriousA11yIssues();
  });

  it("closes on Esc and returns the focus to 使用模板", async () => {
    serveReminders();
    renderWithQuery(<RemindersView />);
    await openTemplates();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "使用模板" })).toHaveFocus(),
    );
  });
});
