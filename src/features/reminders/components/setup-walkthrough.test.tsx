// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Activity } from "react";
import { describe, expect, it } from "vitest";

import { Toaster } from "@/components/toaster";

import type { CreateBatchInput } from "@/features/templates/batch";
import { findTemplate } from "@/features/templates/templates";
import { templateToReminder } from "@/features/templates/to-reminder";
import {
  LEAD_DAYS_DEFAULT,
  reminderOn,
  serveReminders,
} from "@/test/api/test-reminder-server";
import { evaluateNode } from "@/lib/date";
import { freezeToday, TODAY } from "@/test/api/test-today";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { ReminderDto } from "../types";
import { RemindersView } from "./reminders-view";

const api = mockApi();
freezeToday(); // 2026-04-10

/**
 * The reminders API, plus the batch from templates and edits, both of which
 * work out the status the way the server does.
 */
function serve(initial: ReminderDto[] = []) {
  const state = serveReminders(api, initial);
  const patches: { id: string; body: Partial<ReminderDto> }[] = [];
  api.use(
    http.post("/api/template-batches", async ({ request }) => {
      const { templateIds } = (await request.json()) as CreateBatchInput;
      const items = templateIds.map((id) =>
        reminderOn(TODAY, templateToReminder(findTemplate(id)!, TODAY)),
      );
      state.items = [...state.items, ...items];
      return HttpResponse.json({ items }, { status: 201 });
    }),
    http.patch("/api/reminders/:id", async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json()) as Partial<ReminderDto>;
      patches.push({ id, body });
      const old = state.items.find((item) => item.id === id);
      if (old === undefined) {
        return HttpResponse.json(
          { error: { code: "not_found", message: "找不到這個項目" } },
          { status: 404 },
        );
      }
      const item = reminderOn(TODAY, { ...old, ...body });
      state.items = state.items.map((each) => (each.id === id ? item : each));
      return HttpResponse.json({ item });
    }),
  );
  return Object.assign(state, { patches });
}

const view = <RemindersView leadDaysDefault={LEAD_DAYS_DEFAULT} />;

const click = (name: string | RegExp) =>
  userEvent.click(screen.getByRole("button", { name }));

/** The Starter Pack, answering no to everything: 6 items, 5 to set up. */
async function createBatch() {
  await userEvent.click(
    await screen.findByRole("button", { name: "使用模板" }),
  );
  await click(/台灣生活 Starter Pack/);
  for (let question = 0; question < 4; question++) await click("否");
  await click("確認建立");
  return screen.findByText(/^已建立 6 項/);
}

describe("建立結果橫幅", () => {
  it("US-22-AC1 says how many were created and how many need setting up, and keeps N and M as they were", async () => {
    const server = serve();
    const { queryClient } = renderWithQuery(view);

    const message = await createBatch();

    expect(message).toHaveTextContent(
      "已建立 6 項，其中 5 項還需要設定。目前還剩 5 項。",
    );
    expect(message).toHaveFocus();
    expect(server.items).toHaveLength(6);
    expect(
      await screen.findByRole("region", { name: "待設定 5 項" }),
    ).toBeInTheDocument();

    // Set up elsewhere, one and then all: K follows, N and M do not.
    const setUp = (item: ReminderDto) =>
      reminderOn(TODAY, {
        ...item,
        kind: "one_time",
        recurrenceMode: null,
        intervalValue: null,
        intervalUnit: null,
        nextDueDate: "2026-12-31",
      });
    const [first, ...rest] = server.items.filter(
      ({ status }) => status.status === "needs_setup",
    );
    server.items = server.items.map((item) =>
      item === first ? setUp(item) : item,
    );
    await queryClient.refetchQueries();
    await waitFor(() =>
      expect(message).toHaveTextContent(
        "已建立 6 項，其中 5 項還需要設定。目前還剩 4 項。",
      ),
    );

    server.items = server.items.map((item) =>
      rest.includes(item) ? setUp(item) : item,
    );
    await queryClient.refetchQueries();
    await waitFor(() =>
      expect(message).toHaveTextContent(
        "已建立 6 項，其中 5 項還需要設定。都設定好了。",
      ),
    );
    expect(
      screen.queryByRole("button", { name: "逐項設定" }),
    ).not.toBeInTheDocument();
  });

  it("closes with its button, and the focus goes to 新增提醒", async () => {
    serve();
    renderWithQuery(view);
    await createBatch();

    await click("關閉建立結果");

    expect(screen.queryByText(/^已建立/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "新增提醒" })).toHaveFocus();
  });

  it("goes away with the next thing the user does", async () => {
    serve();
    renderWithQuery(view);
    await createBatch();

    await click("新增提醒");
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/^已建立/)).not.toBeInTheDocument();
  });

  it("is gone when the user comes back from another page", async () => {
    serve();
    const { queryClient, rerender } = renderWithQuery(null);
    // What Next.js does with a page the user leaves.
    const page = (mode: "visible" | "hidden") => (
      <QueryClientProvider client={queryClient}>
        <Toaster>
          <Activity mode={mode}>{view}</Activity>
        </Toaster>
      </QueryClientProvider>
    );
    rerender(page("visible"));
    await createBatch();

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(screen.queryByText(/^已建立/)).not.toBeInTheDocument();
  });

  it("shows the next batch in place of the last one", async () => {
    serve();
    renderWithQuery(view);
    await createBatch();

    const message = await createBatch();

    expect(screen.getAllByText(/^已建立/)).toEqual([message]);
    expect(message).toHaveTextContent(
      "已建立 6 項，其中 5 項還需要設定。目前還剩 5 項。",
    );
    expect(
      await screen.findByRole("region", { name: "待設定 10 項" }),
    ).toBeInTheDocument();
  });
});

// Three items to set up, in the section's order, and one that is ready.
function itemsToSetUp() {
  return [
    reminderOn(TODAY, {
      title: "護照效期",
      intervalValue: 10,
      intervalUnit: "year",
      nextDueDate: null,
      anchorDay: null,
    }),
    reminderOn(TODAY, {
      title: "機車保養",
      intervalValue: null,
      nextDueDate: null,
      anchorDay: null,
    }),
    reminderOn(TODAY, {
      title: "健保卡",
      kind: "one_time",
      recurrenceMode: null,
      intervalValue: null,
      intervalUnit: null,
      nextDueDate: null,
      anchorDay: null,
    }),
    reminderOn(TODAY, { title: "繳房租" }),
  ];
}

const drawer = () => screen.getByRole("dialog");

/** Checks the drawer shows `title` at `progress`, with the focus on top. */
async function expectStep(progress: string, title: string) {
  await waitFor(() =>
    expect(within(drawer()).getByLabelText("名稱（必填）")).toHaveValue(title),
  );
  expect(drawer()).toHaveAccessibleName(`編輯提醒逐項設定 ${progress}`);
}

async function startFromSection() {
  const section = await screen.findByRole("region", { name: /^待設定/ });
  const button = within(section).getByRole("button", { name: "逐項設定" });
  await userEvent.click(button);
  return button;
}

describe("逐項設定", () => {
  it("US-22-AC3 opens each item's edit form in turn, with progress, skip and close", async () => {
    const server = serve(itemsToSetUp());
    renderWithQuery(view);

    const button = await startFromSection();

    // The same form as editing, one after another.
    await expectStep("1/3", "護照效期");
    expect(within(drawer()).getByLabelText("每隔")).toHaveValue("10");
    await click("跳過這項");
    await expectStep("2/3", "機車保養");
    expect(
      screen.getByRole("heading", { name: /逐項設定 2\/3/ }),
    ).toHaveFocus();

    await click("結束設定");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(button).toHaveFocus());
    expect(server.patches).toEqual([]);
    expect(screen.queryByText(/項待設定。|都補完了/)).not.toBeInTheDocument();
  });

  it("US-22-AC6 goes on after a save that leaves the item not set up, and says how many are left after the round", async () => {
    const server = serve(itemsToSetUp());
    renderWithQuery(view);
    await startFromSection();

    // Saved, still without a date.
    await expectStep("1/3", "護照效期");
    await userEvent.type(
      within(drawer()).getByLabelText("備註"),
      "放在書桌抽屜",
    );
    await click("儲存");
    await expectStep("2/3", "機車保養");
    expect(
      screen.getByRole("heading", { name: /逐項設定 2\/3/ }),
    ).toHaveFocus();
    await click("跳過這項");
    await expectStep("3/3", "健保卡");
    await userEvent.type(
      within(drawer()).getByLabelText("下一次到期日"),
      "2026-12-31",
    );
    await click("儲存");

    const result = await screen.findByText("還有 2 項待設定。");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(result).toHaveFocus());
    expect(server.patches.map(({ body }) => body)).toEqual([
      { note: "放在書桌抽屜" },
      { nextDueDate: "2026-12-31" },
    ]);
    const section = screen.getByRole("region", { name: "待設定 2 項" });
    expect(within(section).getByText("護照效期")).toBeInTheDocument();
    expect(within(section).getByText("機車保養")).toBeInTheDocument();
  });

  it("US-22-AC4 takes an item out of 待設定 once it has a date and an interval, and it starts to remind", async () => {
    const server = serve(itemsToSetUp());
    renderWithQuery(view);
    await startFromSection();

    await expectStep("1/3", "護照效期");
    await userEvent.type(
      within(drawer()).getByLabelText("下一次到期日"),
      "2026-06-01",
    );
    await click("儲存");
    await expectStep("2/3", "機車保養");
    await click("結束設定");

    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: "待設定 2 項" }),
      ).not.toHaveTextContent("護照效期"),
    );
    const normal = screen.getByRole("region", { name: /^正常/ });
    expect(within(normal).getByText("護照效期")).toBeInTheDocument();
    // The daily digest picks it up: N days before, on the day, overdue.
    const passport = server.items.find(({ title }) => title === "護照效期")!;
    expect(evaluateNode(passport, "2026-05-25", LEAD_DAYS_DEFAULT)).toBe(
      "lead",
    );
    expect(evaluateNode(passport, "2026-06-01", LEAD_DAYS_DEFAULT)).toBe("due");
  });

  it("starts from the banner too, and the banner counts down meanwhile", async () => {
    serve();
    renderWithQuery(view);
    const message = await createBatch();

    await userEvent.click(
      within(message.parentElement!).getByRole("button", { name: "逐項設定" }),
    );
    const first = within(drawer()).getByLabelText("名稱（必填）");
    await waitFor(() => expect(first).toHaveFocus());
    // Whatever it lacked, a date on a one-time item sets it up.
    await userEvent.click(within(drawer()).getByLabelText("單次"));
    await userEvent.type(
      within(drawer()).getByLabelText("下一次到期日"),
      "2026-12-31",
    );
    await click("儲存");

    await waitFor(() =>
      expect(drawer()).toHaveAccessibleName(/逐項設定 2\/5$/),
    );
    await waitFor(() => expect(message).toHaveTextContent("目前還剩 4 項。"));
    expect(message).toHaveTextContent("已建立 6 項，其中 5 項還需要設定。");
  });

  it("passes over items deleted or set up elsewhere meanwhile", async () => {
    const server = serve(itemsToSetUp());
    const { queryClient } = renderWithQuery(view);
    await startFromSection();
    await expectStep("1/3", "護照效期");

    // Another device deletes 機車保養.
    server.items = server.items.filter(({ title }) => title !== "機車保養");
    await queryClient.refetchQueries();
    await click("跳過這項");

    await expectStep("3/3", "健保卡");
  });

  it("keeps the item and what was typed when saving fails", async () => {
    const server = serve(itemsToSetUp());
    renderWithQuery(view);
    await startFromSection();
    await expectStep("1/3", "護照效期");

    // Deleted on another device while open.
    server.items = server.items.filter(({ title }) => title !== "護照效期");
    await userEvent.type(within(drawer()).getByLabelText("備註"), "抽屜");
    await click("儲存");

    const alert = await within(drawer()).findByRole("alert");
    expect(alert).toHaveTextContent("找不到這個項目");
    await waitFor(() => expect(alert).toHaveFocus());
    await expectStep("1/3", "護照效期");
    expect(within(drawer()).getByLabelText("備註")).toHaveValue("抽屜");

    await click("跳過這項");
    await expectStep("2/3", "機車保養");
  });

  it("says all are done when a round leaves nothing to set up", async () => {
    serve(itemsToSetUp().slice(2));
    renderWithQuery(view);
    await startFromSection();
    await expectStep("1/1", "健保卡");

    await userEvent.type(
      within(drawer()).getByLabelText("下一次到期日"),
      "2026-12-31",
    );
    await click("儲存");

    const result = await screen.findByText("待設定的項目都補完了。");
    await waitFor(() => expect(result).toHaveFocus());
    expect(
      screen.queryByRole("region", { name: /^待設定/ }),
    ).not.toBeInTheDocument();
  });
});
