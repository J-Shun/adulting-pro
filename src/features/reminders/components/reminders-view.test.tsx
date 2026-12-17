// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import { reminderDto } from "@/test/api/test-reminder-dto";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import { useAskForFilter } from "../filter-request";
import type { ReminderDto } from "../types";
import { RemindersView } from "./reminders-view";

const api = mockApi();

function listReturns(items: ReminderDto[]) {
  api.use(http.get("/api/reminders", () => HttpResponse.json({ items })));
}

function listFails() {
  api.use(http.get("/api/reminders", () => HttpResponse.error()));
}

function overdue(title: string) {
  return reminderDto({ title, status: { status: "overdue", daysOverdue: 1 } });
}

describe("RemindersView loading states", () => {
  it("shows the skeleton, then the reminders", async () => {
    listReturns([
      reminderDto({
        title: "洗冷氣濾網",
        category: "居家",
        recurrenceMode: "completion_based",
        intervalValue: 3,
        digestEnabled: false,
        status: { status: "overdue", daysOverdue: 2 },
      }),
    ]);
    renderWithQuery(<RemindersView />);

    expect(screen.getByRole("status")).toHaveTextContent("載入提醒中");

    const row = await screen.findByRole("listitem");
    expect(screen.queryByText("載入提醒中…")).not.toBeInTheDocument();
    expect(within(row).getByText("洗冷氣濾網")).toBeInTheDocument();
    expect(within(row).getByText("居家")).toBeInTheDocument();
    expect(within(row).getByText("逾期 2 天")).toBeInTheDocument();
    expect(within(row).getByText("每 3 個月・依完成日")).toBeInTheDocument();
    expect(within(row).getByText("Email 通知：關")).toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    listFails();
    renderWithQuery(<RemindersView />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("連線失敗");

    listReturns([overdue("繳房租")]);
    await userEvent.click(screen.getByRole("button", { name: "再試一次" }));

    expect(await screen.findByText("繳房租")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the list on screen when a refresh fails", async () => {
    listReturns([overdue("繳房租")]);
    const { queryClient } = renderWithQuery(<RemindersView />);
    await screen.findByText("繳房租");

    listFails();
    await queryClient.refetchQueries();

    expect(await screen.findByRole("alert")).toHaveTextContent("無法更新");
    expect(screen.getByText("繳房租")).toBeInTheDocument();
  });

  it("invites a first reminder when there are none", async () => {
    listReturns([]);
    renderWithQuery(<RemindersView />);

    expect(await screen.findByText("還沒有任何提醒")).toBeInTheDocument();
  });
});

describe("RemindersView groups", () => {
  it("US-23-AC1 lists every reminder in progress, however far away", async () => {
    listReturns([
      reminderDto({ title: "換護照", status: { status: "needs_setup" } }),
      overdue("繳房租"),
      reminderDto({
        title: "報稅",
        status: { status: "normal", daysLeft: 183 },
      }),
    ]);
    renderWithQuery(<RemindersView />);

    const normal = await screen.findByRole("region", { name: "正常 1 項" });
    expect(within(normal).getByText("報稅")).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual(["待設定 1 項", "逾期 1 項", "正常 1 項"]);
  });

  it("US-22-AC2 asks to set up items without a date, at the top", async () => {
    listReturns([
      overdue("繳房租"),
      reminderDto({
        title: "換護照",
        nextDueDate: null,
        status: { status: "needs_setup" },
      }),
    ]);
    renderWithQuery(<RemindersView />);

    await screen.findByText("換護照");
    const [first] = screen.getAllByRole("region");
    expect(first).toHaveAccessibleName("待設定 1 項");
    expect(
      within(first!).getByText("尚未設定・不會寄送提醒"),
    ).toBeInTheDocument();
    expect(
      within(first!).getByRole("button", { name: "設定「換護照」" }),
    ).toBeInTheDocument();
  });

  it("US-23-AC4 hides completed and disabled reminders until filtered for", async () => {
    listReturns([
      overdue("繳房租"),
      reminderDto({ title: "退租", status: { status: "completed" } }),
      reminderDto({ title: "健身房", status: { status: "disabled" } }),
    ]);
    renderWithQuery(<RemindersView />);
    await screen.findByText("繳房租");
    expect(screen.getByRole("listitem")).toHaveTextContent("繳房租");

    const status = screen.getByLabelText("狀態");
    await userEvent.selectOptions(status, "已完成");
    expect(screen.getByRole("listitem")).toHaveTextContent("退租");

    await userEvent.selectOptions(status, "已停用");
    expect(screen.getByRole("listitem")).toHaveTextContent("健身房");
  });
});

describe("RemindersView filters", () => {
  it("combines category and keyword, and clears back to the start", async () => {
    listReturns([
      { ...overdue("繳房租"), category: "居家" },
      { ...overdue("洗冷氣"), category: "居家" },
      { ...overdue("洗車"), category: "交通" },
    ]);
    renderWithQuery(<RemindersView />);
    await screen.findByText("繳房租");

    await userEvent.selectOptions(screen.getByLabelText("分類"), "居家");
    await userEvent.type(screen.getByLabelText("搜尋"), "洗");
    expect(screen.getByRole("listitem")).toHaveTextContent("洗冷氣");

    await userEvent.type(screen.getByLabelText("搜尋"), "衣機");
    expect(screen.getByText("沒有符合的項目")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "清除篩選" }));

    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByLabelText("狀態")).toHaveDisplayValue("進行中");
  });

  function AskForNeedsAttention() {
    const ask = useAskForFilter();
    return (
      <button type="button" onClick={() => ask("needs_attention")}>
        要求需處理
      </button>
    );
  }

  const mixedList = () =>
    listReturns([
      overdue("繳房租"),
      reminderDto({
        title: "換濾網",
        status: { status: "due_soon", daysLeft: 2 },
      }),
      reminderDto({
        title: "洗車",
        status: { status: "normal", daysLeft: 30 },
      }),
      reminderDto({ title: "換護照", status: { status: "needs_setup" } }),
    ]);

  it("switches to 需處理 when asked from elsewhere, and moves the focus to the status filter", async () => {
    mixedList();
    renderWithQuery(
      <>
        <AskForNeedsAttention />
        <RemindersView />
      </>,
    );
    await screen.findByText("繳房租");
    await userEvent.selectOptions(screen.getByLabelText("狀態"), "normal");
    await userEvent.type(screen.getByLabelText("搜尋"), "洗");

    await userEvent.click(screen.getByRole("button", { name: "要求需處理" }));

    const status = screen.getByLabelText("狀態");
    expect(status).toHaveDisplayValue("需處理");
    expect(status).toHaveFocus();
    expect(screen.getByLabelText("搜尋")).toHaveValue("");
    const titles = screen
      .getAllByRole("listitem")
      .map((row) => row.textContent);
    expect(titles).toEqual([
      expect.stringContaining("繳房租"),
      expect.stringContaining("換濾網"),
    ]);
  });

  it("shows 需處理 when the request came before the dashboard opened", async () => {
    mixedList();
    function App() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <AskForNeedsAttention />
          <button type="button" onClick={() => setOpen(true)}>
            開啟提醒
          </button>
          {open && <RemindersView />}
        </>
      );
    }
    renderWithQuery(<App />);

    await userEvent.click(screen.getByRole("button", { name: "要求需處理" }));
    await userEvent.click(screen.getByRole("button", { name: "開啟提醒" }));

    await screen.findByText("繳房租");
    expect(screen.getByLabelText("狀態")).toHaveDisplayValue("需處理");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("offers the rest when nothing is in progress", async () => {
    listReturns([
      reminderDto({ title: "退租", status: { status: "completed" } }),
    ]);
    renderWithQuery(<RemindersView />);

    expect(await screen.findByText("目前沒有進行中的提醒")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "查看全部" }));

    expect(screen.getByRole("listitem")).toHaveTextContent("退租");
  });

  it("passes axe: loading, the list, and no results", async () => {
    listReturns([overdue("繳房租")]);
    renderWithQuery(<RemindersView />);
    await expectNoSeriousA11yIssues();

    await screen.findByRole("listitem");
    await expectNoSeriousA11yIssues();

    await userEvent.type(screen.getByLabelText("搜尋"), "找不到");
    await screen.findByText("沒有符合的項目");
    await expectNoSeriousA11yIssues();
  });
});
