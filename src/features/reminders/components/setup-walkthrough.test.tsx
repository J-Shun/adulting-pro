// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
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
