// @vitest-environment jsdom
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import { reminderOn, serveReminders } from "@/test/api/test-reminder-server";
import { NOW, TODAY } from "@/test/api/test-today";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { ReminderDto } from "../types";
import { RemindersView } from "./reminders-view";

const api = mockApi();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW); // 2026-04-10 in Taipei
});
afterEach(() => {
  vi.useRealTimers();
});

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

const view = <RemindersView />;
const menuButton = (title: string) =>
  screen.getByRole("button", { name: `更多操作「${title}」` });
const heading = (name: string) => screen.getByRole("heading", { name });

async function renderList(items: ReminderDto[]) {
  const server = serveReminders(api, items);
  renderWithQuery(view);
  await screen.findByRole("heading", { name: items[0]!.title });
  return server;
}

/** Opens the menu of a reminder and presses one of its entries. */
async function choose(title: string, entry: string) {
  await userEvent.click(menuButton(title));
  await userEvent.click(screen.getByRole("menuitem", { name: entry }));
}

describe("the menu", () => {
  it.each([
    ["active", "進行中", ["停用", "刪除"]],
    ["disabled", "已停用", ["重新啟用", "刪除"]],
    ["completed", "已完成", ["重新開啟", "刪除"]],
  ] as const)(
    "offers what fits a reminder that is %s",
    async (lifecycle, filter, entries) => {
      // Only one-time reminders are ever completed.
      const item = {
        ...rent,
        kind: "one_time",
        recurrenceMode: null,
        intervalValue: null,
        intervalUnit: null,
        lifecycle,
      } as const;
      serveReminders(api, [reminderOn(TODAY, item)]);
      renderWithQuery(view);
      await userEvent.selectOptions(
        await screen.findByLabelText("狀態"),
        filter,
      );

      await userEvent.click(menuButton("繳房租"));

      expect(
        screen.getAllByRole("menuitem").map((entry) => entry.textContent),
      ).toEqual(entries);
    },
  );

  it("works with the keyboard, and Esc returns to its button", async () => {
    await renderList([rent]);
    act(() => menuButton("繳房租").focus());

    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("menuitem", { name: "停用" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await waitFor(() => expect(menuButton("繳房租")).toHaveFocus());
  });
});

describe("disabling", () => {
  it("takes the reminder off the list and moves on to the next", async () => {
    const server = await renderList([rent, insurance]);

    await choose("繳房租", "停用");

    expect(await screen.findByText("已停用「繳房租」")).toBeInTheDocument();
    expect(server.items[0]).toMatchObject({ lifecycle: "disabled" });
    expect(
      screen.queryByRole("heading", { name: "繳房租" }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(heading("繳保費")).toHaveFocus());
  });

  it("US-09-AC4 offers to undo for 5 seconds, with or without a date", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
    const passport = reminderOn(TODAY, { title: "換護照", nextDueDate: null });
    const server = await renderList([rent, passport]);

    for (const item of [rent, passport]) {
      await choose(item.title, "停用");
      await screen.findByText(`已停用「${item.title}」`);
      await userEvent.click(screen.getByRole("button", { name: "復原" }));

      expect(
        await screen.findByText(`已復原「${item.title}」`),
      ).toBeInTheDocument();
      await waitFor(() => expect(heading(item.title)).toHaveFocus());
    }
    expect(server.items).toEqual([rent, passport]);

    // Not pressed, the offer ends after 5 seconds.
    await choose("繳房租", "停用");
    await screen.findByRole("button", { name: "復原" });
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(screen.getByRole("button", { name: "復原" })).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    expect(
      screen.queryByRole("button", { name: "復原" }),
    ).not.toBeInTheDocument();
  });

  it("explains a failure, and can be tried again", async () => {
    const server = await renderList([rent]);
    api.use(
      http.post("/api/reminders/:id/disable", () => HttpResponse.error(), {
        once: true,
      }),
    );

    await choose("繳房租", "停用");
    expect(await screen.findByText("無法停用「繳房租」")).toBeInTheDocument();
    expect(heading("繳房租")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "再試一次" }));
    expect(await screen.findByText("已停用「繳房租」")).toBeInTheDocument();
    expect(server.requests).toHaveLength(1);
  });
});

// Opens the panel for a reminder that the default filter hides.
async function openHidden(item: ReminderDto, filter: string, entry: string) {
  const server = serveReminders(api, [item]);
  renderWithQuery(view);
  await userEvent.selectOptions(await screen.findByLabelText("狀態"), filter);
  await choose(item.title, entry);
  const panel = await screen.findByRole("dialog", {
    name: `${entry}「${item.title}」`,
  });
  return { server, panel: within(panel) };
}

describe("making active again", () => {
  it("asks to confirm the date of a disabled reminder, and warns if it has passed", async () => {
    const { server, panel } = await openHidden(
      reminderOn(TODAY, { ...rent, lifecycle: "disabled" }),
      "已停用",
      "重新啟用",
    );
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
    const { server, panel } = await openHidden(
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
      "重新開啟",
    );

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
    const server = await renderList(items);
    await choose("繳房租", "刪除");
    const question = await screen.findByRole("alertdialog", {
      name: "要刪除「繳房租」嗎？",
    });
    return { server, question };
  }

  it("asks first, and cancelling deletes nothing", async () => {
    const { server, question } = await askToDelete([rent]);
    expect(question).toHaveAccessibleDescription(/完成歷史會一併刪除/);

    await userEvent.click(
      within(question).getByRole("button", { name: "取消" }),
    );

    await waitFor(() => expect(question).not.toBeInTheDocument());
    await waitFor(() => expect(menuButton("繳房租")).toHaveFocus());
    expect(server.requests).toEqual([]);
  });

  it("removes the reminder and moves on to the next", async () => {
    const { server, question } = await askToDelete([rent, insurance]);

    await userEvent.click(
      within(question).getByRole("button", { name: "確定刪除" }),
    );

    expect(await screen.findByText("已刪除「繳房租」")).toBeInTheDocument();
    expect(question).not.toBeInTheDocument();
    expect(server.items).toEqual([insurance]);
    await waitFor(() => expect(heading("繳保費")).toHaveFocus());
  });

  it("explains a failure in place, and not the next time it asks", async () => {
    const { question } = await askToDelete([rent]);
    api.use(http.delete("/api/reminders/:id", () => HttpResponse.error()));

    await userEvent.click(
      within(question).getByRole("button", { name: "確定刪除" }),
    );
    expect(await within(question).findByRole("alert")).toHaveTextContent(
      "連線失敗",
    );

    await userEvent.click(
      within(question).getByRole("button", { name: "取消" }),
    );
    await waitFor(() => expect(question).not.toBeInTheDocument());
    await choose("繳房租", "刪除");
    expect(
      within(await screen.findByRole("alertdialog")).queryByRole("alert"),
    ).not.toBeInTheDocument();
  });
});

describe("leaving the page", () => {
  it.each([
    ["the menu", null, "menu"],
    ["the question", "刪除", "alertdialog"],
  ] as const)("closes %s", async (_name, entry, role) => {
    serveReminders(api, [rent]);
    const { rerender } = renderWithQuery(null);
    // What Next.js does with a page the user leaves.
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>{view}</Activity>
    );
    rerender(page("visible"));
    await screen.findByRole("heading", { name: "繳房租" });
    if (entry === null) await userEvent.click(menuButton("繳房租"));
    else await choose("繳房租", entry);
    expect(await screen.findByRole(role)).toBeInTheDocument();

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(screen.queryByRole(role)).not.toBeInTheDocument();
  });

  it("passes axe: the menu and the delete question", async () => {
    await renderList([rent]);
    await userEvent.click(menuButton("繳房租"));
    await expectNoSeriousA11yIssues();

    await userEvent.click(screen.getByRole("menuitem", { name: "刪除" }));
    await screen.findByRole("alertdialog");
    await expectNoSeriousA11yIssues();
  });

  it.each([
    ["重新啟用", "已停用", { lifecycle: "disabled" } as const],
    [
      "重新開啟",
      "已完成",
      {
        kind: "one_time",
        recurrenceMode: null,
        intervalValue: null,
        intervalUnit: null,
        lifecycle: "completed",
      } as const,
    ],
  ])(
    "passes axe in the %s dialog, and Esc returns to the menu button",
    async (entry, filter, changes) => {
      await openHidden(
        reminderOn(TODAY, { ...rent, ...changes }),
        filter,
        entry,
      );
      await expectNoSeriousA11yIssues();

      await userEvent.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      await waitFor(() => expect(menuButton("繳房租")).toHaveFocus());
    },
  );
});
