// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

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
