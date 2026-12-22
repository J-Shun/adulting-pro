// @vitest-environment jsdom
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Activity } from "react";
import { describe, expect, it } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import { reminderOn, serveReminders } from "@/test/api/test-reminder-server";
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

// Completions of rent, latest first; the latest led to its due date.
function history(length: number): ReminderLogDto[] {
  return Array.from({ length }, (_, i) => ({
    id: `log-${i}`,
    completedOn: `2026-03-${String(28 - i).padStart(2, "0")}`,
    dueBefore: "2026-03-07",
    dueAfter: "2026-04-07",
  }));
}

const view = <RemindersView />;
const titleButton = (title: string) =>
  screen.getByRole("button", { name: title });

async function openDetails(
  item: ReminderDto,
  logs: ReminderLogDto[] = [],
  { canUndo = true } = {},
) {
  const server = serveReminders(api, [item]);
  server.canUndo = canUndo;
  server.logs[item.id] = logs;
  renderWithQuery(view);
  await userEvent.click(
    await screen.findByRole("button", { name: item.title }),
  );
  const panel = screen.getByRole("dialog", { name: item.title });
  return { server, panel, inPanel: within(panel) };
}

describe("reading a reminder", () => {
  it("US-25-AC1 shows the schedule, the note and the history, with nothing to edit", async () => {
    const { panel, inPanel } = await openDetails(
      { ...rent, category: "租屋", note: "匯款\n給房東", leadDays: 14 },
      history(1),
    );

    for (const [name, value] of [
      ["到期日", "2026/04/07（二）"],
      ["週期", "每 1 個月・依到期日"],
      ["提前提醒", "2 週"],
      ["分類", "租屋"],
    ]) {
      expect(inPanel.getByText(name!).nextSibling).toHaveTextContent(value!);
    }
    expect(inPanel.getByText("逾期 3 天")).toBeInTheDocument();
    expect(inPanel.getByRole("region", { name: "備註" })).toHaveTextContent(
      "匯款 給房東",
    );
    expect(
      await inPanel.findByText("2026/03/28（六）完成"),
    ).toBeInTheDocument();
    expect(panel.querySelector("input, select, textarea")).toBeNull();
    expect(
      inPanel.getAllByRole("button").map((button) => button.textContent),
    ).toEqual(["復原", "關閉"]);
  });

  it("says what is not set, and leaves out what is empty", async () => {
    const { inPanel } = await openDetails(
      reminderOn(TODAY, {
        title: "換護照",
        nextDueDate: null,
        intervalValue: null,
        intervalUnit: null,
      }),
    );

    expect(inPanel.getByText("尚未設定")).toBeInTheDocument();
    expect(inPanel.getByText("週期未設定")).toBeInTheDocument();
    expect(inPanel.getByText("提前提醒").nextSibling).toHaveTextContent("1 週");
    expect(inPanel.queryByText("分類")).not.toBeInTheDocument();
    expect(inPanel.queryByText("備註")).not.toBeInTheDocument();
  });

  it("US-25-AC2 links web addresses in the note and shows the rest as text", async () => {
    const note =
      "官網：https://tax.nat.gov.tw/。\n<b>粗體</b> javascript:alert(1)";
    const { inPanel } = await openDetails({ ...rent, note });

    const link = inPanel.getByRole("link");
    expect(link).toHaveAttribute("href", "https://tax.nat.gov.tw/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(inPanel.getByRole("region", { name: "備註" })).toHaveTextContent(
      "<b>粗體</b> javascript:alert(1)",
    );
  });
});

describe("completion history", () => {
  it("shows the last 5, the rest on request, and undo only on the latest", async () => {
    const { inPanel } = await openDetails(rent, history(7));

    const list = within(await inPanel.findByRole("list", { name: "完成歷史" }));
    expect(list.getAllByRole("listitem")).toHaveLength(5);
    const [latest] = list.getAllByRole("listitem");
    expect(latest).toHaveTextContent("2026/03/28（六）完成");
    expect(latest).toHaveTextContent(
      "原到期日 2026/03/07（六），下一次 2026/04/07（二）",
    );

    await userEvent.click(
      inPanel.getByRole("button", { name: "顯示全部 7 筆" }),
    );

    expect(list.getAllByRole("listitem")).toHaveLength(7);
    expect(list.getAllByRole("button")).toEqual([
      within(latest!).getByRole("button", { name: /^復原/ }),
    ]);
  });

  it("undoes the latest, closes the panel and says so", async () => {
    const { server, panel, inPanel } = await openDetails(rent, history(2));

    await userEvent.click(
      await inPanel.findByRole("button", { name: /^復原/ }),
    );

    expect(await screen.findByText("已復原「繳房租」")).toBeInTheDocument();
    expect(panel).not.toBeInTheDocument();
    expect(server.requests).toEqual([
      { action: "undo", id: rent.id, body: { logId: "log-0" } },
    ]);
    // The date on the sticker, how late it is on the badge.
    const row = screen.getByRole("heading", { name: "繳房租" }).closest("li");
    expect(row).toHaveTextContent("3/7（六）");
    expect(row).toHaveTextContent("逾期 34 天");
  });

  it("moves the focus along when undoing moves the reminder", async () => {
    // Due later, so undoing takes it from "normal" to "overdue".
    const { inPanel } = await openDetails(
      reminderOn(TODAY, { ...rent, nextDueDate: "2026-05-07" }),
      history(1),
    );

    await userEvent.click(
      await inPanel.findByRole("button", { name: /^復原/ }),
    );
    await screen.findByText("已復原「繳房租」");

    expect(screen.getByRole("region", { name: "逾期 1 項" })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "繳房租" })).toHaveFocus(),
    );
  });

  it("explains why there is nothing to undo", async () => {
    const { inPanel } = await openDetails(rent, history(1), { canUndo: false });

    expect(
      await inPanel.findByText("這個項目在完成後已經變更，無法復原。"),
    ).toBeInTheDocument();
    expect(
      inPanel.queryByRole("button", { name: /^復原/ }),
    ).not.toBeInTheDocument();
  });

  it("can be loaded again after a failure", async () => {
    const opened = openDetails(rent);
    api.use(
      http.get("/api/reminders/:id/logs", () => HttpResponse.error(), {
        once: true,
      }),
    );
    const { inPanel } = await opened;

    await userEvent.click(
      await inPanel.findByRole("button", { name: "再試一次" }),
    );

    expect(await inPanel.findByText("還沒有完成紀錄。")).toBeInTheDocument();
  });
});

describe("the panel and the page", () => {
  it("opens with the keyboard, focuses the panel, and Esc returns to the title", async () => {
    serveReminders(api, [{ ...rent, note: "https://a.tw" }]);
    renderWithQuery(view);
    await screen.findByRole("heading", { name: "繳房租" });

    act(() => titleButton("繳房租").focus());
    await userEvent.keyboard("{Enter}");
    // Not the link: pressing Enter again would open it.
    const panel = screen.getByRole("dialog", { name: "繳房租" });
    expect(panel).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(panel).not.toBeInTheDocument());
    await waitFor(() => expect(titleButton("繳房租")).toHaveFocus());
  });

  it("is closed when the user comes back from another page", async () => {
    serveReminders(api, [rent]);
    const { rerender } = renderWithQuery(null);
    // What Next.js does with a page the user leaves.
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>{view}</Activity>
    );
    rerender(page("visible"));
    await userEvent.click(
      await screen.findByRole("button", { name: "繳房租" }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("passes axe", async () => {
    const { inPanel } = await openDetails(rent, history(7));
    await inPanel.findByRole("button", { name: /顯示全部/ });
    await expectNoSeriousA11yIssues();
  });
});
