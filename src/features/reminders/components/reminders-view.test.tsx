// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { reminderDto } from "@/test/api/test-reminder-dto";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { ReminderDto } from "../types";
import { RemindersView } from "./reminders-view";

const api = mockApi();

function listReturns(items: ReminderDto[]) {
  api.use(http.get("/api/reminders", () => HttpResponse.json({ items })));
}

function listFails() {
  api.use(http.get("/api/reminders", () => HttpResponse.error()));
}

describe("RemindersView loading states", () => {
  it("shows the skeleton, then the reminders", async () => {
    listReturns([
      reminderDto({
        title: "洗冷氣濾網",
        category: "居家",
        recurrenceMode: "completion_based",
        intervalValue: 3,
        emailEnabled: false,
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

    listReturns([reminderDto({ title: "繳房租" })]);
    await userEvent.click(screen.getByRole("button", { name: "再試一次" }));

    expect(await screen.findByText("繳房租")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the list on screen when a refresh fails", async () => {
    listReturns([reminderDto({ title: "繳房租" })]);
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
