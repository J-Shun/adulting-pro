// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Activity } from "react";
import { describe, expect, it } from "vitest";

import { Toaster } from "@/components/toaster";
import {
  LEAD_DAYS_DEFAULT,
  reminderOn,
  serveReminders,
} from "@/test/api/test-reminder-server";
import { freezeToday, TODAY } from "@/test/api/test-today";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { ReminderDto, ReminderLogDto } from "../types";
import { RemindersView } from "./reminders-view";

const api = mockApi();
freezeToday(); // 2026-04-10

const rent = reminderOn(TODAY, {
  title: "繳房租",
  nextDueDate: "2026-04-07",
  anchorDay: 7,
});
const insurance = reminderOn(TODAY, {
  title: "繳保費",
  nextDueDate: "2026-04-08",
  anchorDay: 8,
});

// Completions of rent, latest first; the latest led to its due date.
function history(length: number): ReminderLogDto[] {
  return Array.from({ length }, (_, i) => ({
    id: `log-${i}`,
    completedOn: `2026-03-${String(28 - i).padStart(2, "0")}`,
    dueBefore: "2026-03-07",
    dueAfter: "2026-04-07",
  }));
}

async function openDrawer(
  items: ReminderDto[],
  logs: ReminderLogDto[] = [],
  { canUndo = true } = {},
) {
  const item = items[0]!;
  const server = serveReminders(api, items);
  server.canUndo = canUndo;
  server.logs[item.id] = logs;
  renderWithQuery(<RemindersView leadDaysDefault={LEAD_DAYS_DEFAULT} />);
  await userEvent.click(
    await screen.findByRole("button", { name: `編輯「${item.title}」` }),
  );
  const drawer = screen.getByRole("dialog", { name: "編輯提醒" });
  return { server, drawer, inDrawer: within(drawer) };
}

describe("completion history", () => {
  it("shows the last 5, the rest on request, and undo only on the latest", async () => {
    const { inDrawer } = await openDrawer([rent], history(7));

    const list = within(
      await inDrawer.findByRole("list", { name: "完成歷史" }),
    );
    expect(list.getAllByRole("listitem")).toHaveLength(5);
    const [latest] = list.getAllByRole("listitem");
    expect(latest).toHaveTextContent("2026/03/28（六） 完成");
    expect(latest).toHaveTextContent(
      "原到期日 2026/03/07（六），下一次 2026/04/07（二）",
    );

    await userEvent.click(
      inDrawer.getByRole("button", { name: "顯示全部 7 筆" }),
    );

    expect(list.getAllByRole("listitem")).toHaveLength(7);
    expect(list.getAllByRole("button")).toEqual([
      within(latest!).getByRole("button", { name: /^復原/ }),
    ]);
  });

  it("undoes the latest, closes the drawer and says so", async () => {
    const { server, drawer, inDrawer } = await openDrawer([rent], history(2));

    await userEvent.click(
      await inDrawer.findByRole("button", { name: /^復原/ }),
    );

    expect(await screen.findByText("已復原「繳房租」")).toBeInTheDocument();
    expect(drawer).not.toBeInTheDocument();
    expect(server.requests).toEqual([
      { action: "undo", id: rent.id, body: { logId: "log-0" } },
    ]);
    expect(
      screen.getByRole("heading", { name: "繳房租" }).closest("li"),
    ).toHaveTextContent("3/7（六）・逾期 34 天");
  });

  it("explains why there is nothing to undo", async () => {
    const { inDrawer } = await openDrawer([rent], history(1), {
      canUndo: false,
    });

    expect(
      await inDrawer.findByText("這個項目在完成後已經變更，無法復原。"),
    ).toBeInTheDocument();
    expect(
      inDrawer.queryByRole("button", { name: /^復原/ }),
    ).not.toBeInTheDocument();
  });

  it("can be loaded again after a failure", async () => {
    const opened = openDrawer([rent]);
    api.use(
      http.get("/api/reminders/:id/logs", () => HttpResponse.error(), {
        once: true,
      }),
    );
    const { inDrawer } = await opened;

    await userEvent.click(
      await inDrawer.findByRole("button", { name: "再試一次" }),
    );

    expect(await inDrawer.findByText("還沒有完成紀錄。")).toBeInTheDocument();
  });
});

describe("completing in the drawer", () => {
  it("closes the drawer and moves on to the next reminder", async () => {
    const { drawer, inDrawer } = await openDrawer([rent, insurance]);

    await userEvent.click(
      inDrawer.getByRole("button", { name: "完成「繳房租」" }),
    );

    expect(await screen.findByText("已完成「繳房租」")).toBeInTheDocument();
    expect(drawer).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "繳保費" })).toHaveFocus(),
    );
  });

  it("completes on another day without saving the form", async () => {
    const { server, inDrawer } = await openDrawer([rent]);

    await userEvent.click(
      inDrawer.getByRole("button", { name: "改日期完成「繳房租」" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "確認完成" }));

    // A PATCH would fail the test: the server above does not know it.
    await screen.findByText("已完成「繳房租」");
    expect(server.requests.map(({ action }) => action)).toEqual(["complete"]);
  });

  it("waits until changes in the form are saved or dropped", async () => {
    const { server, drawer, inDrawer } = await openDrawer([rent], history(1));
    await inDrawer.findByRole("button", { name: /^復原/ });

    await userEvent.type(inDrawer.getByLabelText("備註"), "匯款");

    expect(inDrawer.getByText(/有未儲存的變更/)).toBeInTheDocument();
    expect(inDrawer.getByRole("button", { name: /^復原/ })).toBeDisabled();
    await userEvent.click(
      inDrawer.getByRole("button", { name: "完成「繳房租」" }),
    );
    await userEvent.click(
      inDrawer.getByRole("button", { name: "改日期完成「繳房租」" }),
    );
    expect(server.requests).toEqual([]);
    expect(screen.getAllByRole("dialog")).toEqual([drawer]);

    await userEvent.clear(inDrawer.getByLabelText("備註"));
    expect(inDrawer.queryByText(/有未儲存的變更/)).not.toBeInTheDocument();
  });
});

describe("disabling", () => {
  it("takes the reminder off the list and moves on to the next", async () => {
    const { server, drawer, inDrawer } = await openDrawer([rent, insurance]);

    await userEvent.click(inDrawer.getByRole("button", { name: "停用" }));

    expect(await screen.findByText("已停用「繳房租」")).toBeInTheDocument();
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    expect(server.items[0]).toMatchObject({ lifecycle: "disabled" });
    expect(
      screen.queryByRole("heading", { name: "繳房租" }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "繳保費" })).toHaveFocus(),
    );
  });

  it("stays open and explains when it fails", async () => {
    const { drawer, inDrawer } = await openDrawer([rent]);
    api.use(
      http.post("/api/reminders/:id/disable", () => HttpResponse.error()),
    );

    await userEvent.click(inDrawer.getByRole("button", { name: "停用" }));

    expect(await inDrawer.findByRole("alert")).toHaveTextContent("連線失敗");
    expect(drawer).toBeInTheDocument();
    expect(inDrawer.getByRole("button", { name: "停用" })).toBeEnabled();
  });
});

// Opens a reminder that the default filter hides.
async function openHidden(item: ReminderDto, filter: string) {
  const server = serveReminders(api, [item]);
  renderWithQuery(<RemindersView leadDaysDefault={LEAD_DAYS_DEFAULT} />);
  await userEvent.selectOptions(await screen.findByLabelText("狀態"), filter);
  await userEvent.click(
    screen.getByRole("button", { name: `編輯「${item.title}」` }),
  );
  return {
    server,
    inDrawer: within(screen.getByRole("dialog", { name: "編輯提醒" })),
  };
}

describe("making active again", () => {
  it("asks to confirm the date of a disabled reminder, and warns if it has passed", async () => {
    const { server, inDrawer } = await openHidden(
      reminderOn(TODAY, { ...rent, lifecycle: "disabled" }),
      "已停用",
    );
    expect(
      inDrawer.queryByRole("button", { name: /^完成/ }),
    ).not.toBeInTheDocument();

    await userEvent.click(inDrawer.getByRole("button", { name: "重新啟用" }));
    const panel = within(screen.getByRole("dialog", { name: "重新啟用" }));
    const date = panel.getByLabelText("下一次到期日");
    expect(date).toHaveValue("2026-04-07");
    expect(panel.getByText(/會立即顯示為逾期/)).toBeInTheDocument();

    fireEvent.change(date, { target: { value: "2026-05-07" } });
    expect(panel.queryByText(/會立即顯示為逾期/)).not.toBeInTheDocument();
    await userEvent.click(panel.getByRole("button", { name: "確認重新啟用" }));

    expect(await screen.findByText("已重新啟用「繳房租」")).toBeInTheDocument();
    expect(server.requests).toEqual([
      { action: "enable", id: rent.id, body: { nextDueDate: "2026-05-07" } },
    ]);
  });

  it("needs a new date to reopen a completed reminder", async () => {
    const { server, inDrawer } = await openHidden(
      reminderOn(TODAY, {
        title: "換護照",
        kind: "one_time",
        recurrenceMode: null,
        intervalValue: null,
        intervalUnit: null,
        nextDueDate: "2026-04-01",
        lifecycle: "completed",
      }),
      "已完成",
    );

    await userEvent.click(inDrawer.getByRole("button", { name: "重新開啟" }));
    const panel = within(screen.getByRole("dialog", { name: "重新開啟" }));
    const date = panel.getByLabelText("下一次到期日");
    const confirm = panel.getByRole("button", { name: "確認重新開啟" });
    expect(date).toHaveValue("");
    expect(confirm).toBeDisabled();

    fireEvent.change(date, { target: { value: "2036-04-01" } });
    await userEvent.click(confirm);

    expect(await screen.findByText("已重新開啟「換護照」")).toBeInTheDocument();
    expect(server.items[0]).toMatchObject({
      lifecycle: "active",
      nextDueDate: "2036-04-01",
    });
  });
});

describe("deleting", () => {
  async function askToDelete(items: ReminderDto[]) {
    const opened = await openDrawer(items);
    await userEvent.click(
      opened.inDrawer.getByRole("button", { name: "刪除" }),
    );
    const question = screen.getByRole("alertdialog", {
      name: "要刪除「繳房租」嗎？",
    });
    return { ...opened, question };
  }

  it("asks first, and cancelling deletes nothing", async () => {
    const { server, drawer, question } = await askToDelete([rent]);
    expect(question).toHaveAccessibleDescription(/完成歷史會一併刪除/);

    await userEvent.click(
      within(question).getByRole("button", { name: "取消" }),
    );

    await waitFor(() => expect(question).not.toBeInTheDocument());
    expect(drawer).toBeInTheDocument();
    expect(server.requests).toEqual([]);
  });

  it("removes the reminder and moves on to the next", async () => {
    const { server, drawer, question } = await askToDelete([rent, insurance]);

    await userEvent.click(
      within(question).getByRole("button", { name: "確定刪除" }),
    );

    expect(await screen.findByText("已刪除「繳房租」")).toBeInTheDocument();
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    expect(server.items).toEqual([insurance]);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "繳保費" })).toHaveFocus(),
    );
  });

  it("is possible with unsaved changes, and explains a failure in place", async () => {
    const { inDrawer } = await openDrawer([rent]);
    api.use(
      http.delete("/api/reminders/:id", () => HttpResponse.error(), {
        once: true,
      }),
    );
    await userEvent.type(inDrawer.getByLabelText("備註"), "匯款");
    await userEvent.click(inDrawer.getByRole("button", { name: "刪除" }));
    const question = within(screen.getByRole("alertdialog"));

    await userEvent.click(question.getByRole("button", { name: "確定刪除" }));
    expect(await question.findByRole("alert")).toHaveTextContent("連線失敗");

    await userEvent.click(question.getByRole("button", { name: "確定刪除" }));
    expect(await screen.findByText("已刪除「繳房租」")).toBeInTheDocument();
  });
});

describe("leaving the page", () => {
  it("closes the question and the drawer", async () => {
    serveReminders(api, [rent]);
    const { queryClient, rerender } = renderWithQuery(null);
    // What Next.js does with a page the user leaves.
    const page = (mode: "visible" | "hidden") => (
      <QueryClientProvider client={queryClient}>
        <Toaster>
          <Activity mode={mode}>
            <RemindersView leadDaysDefault={LEAD_DAYS_DEFAULT} />
          </Activity>
        </Toaster>
      </QueryClientProvider>
    );
    rerender(page("visible"));
    await userEvent.click(
      await screen.findByRole("button", { name: "編輯「繳房租」" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "刪除" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
