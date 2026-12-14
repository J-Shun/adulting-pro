// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

import type { ReminderDto } from "../types";
import { RemindersView } from "./reminders-view";

const api = mockApi();
freezeToday(); // 2026-04-10

const airFilter = reminderOn(TODAY, {
  title: "洗冷氣濾網",
  recurrenceMode: "completion_based",
  intervalValue: 3,
  nextDueDate: "2026-04-08",
  anchorDay: 8,
});
const rent = reminderOn(TODAY, {
  title: "繳房租",
  nextDueDate: "2026-03-01",
  anchorDay: 1,
});

const view = <RemindersView leadDaysDefault={LEAD_DAYS_DEFAULT} />;

async function openPanel(items: ReminderDto[], title = items[0]!.title) {
  const server = serveReminders(api, items);
  const result = renderWithQuery(view);
  await userEvent.click(
    await screen.findByRole("button", { name: `改日期完成「${title}」` }),
  );
  return { server, ...result, panel: screen.getByRole("dialog") };
}

const setDate = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const confirm = () => screen.getByRole("button", { name: "確認完成" });

describe("completing on another day", () => {
  it("starts with today and previews every change", async () => {
    const { server, panel } = await openPanel([airFilter]);
    expect(panel).toHaveAccessibleName("完成「洗冷氣濾網」");
    expect(screen.getByLabelText("完成日期")).toHaveValue(TODAY);
    expect(panel).toHaveTextContent("下一次到期日：2026/07/10（五）");

    setDate("完成日期", "2026-04-05");
    expect(panel).toHaveTextContent("下一次到期日：2026/07/05（日）");

    await userEvent.click(confirm());

    expect(await screen.findByText("下一次 7/5（日）")).toBeInTheDocument();
    expect(panel).not.toBeInTheDocument();
    expect(server.requests[0]!.body).toEqual({
      completedOn: "2026-04-05",
      expectedDueDate: "2026-04-08",
    });
  });

  it.each([
    ["2026-04-11", "完成日不能是未來的日期"],
    ["", "請輸入有效的日期（YYYY-MM-DD）"],
  ])("does not accept %j", async (day, message) => {
    const { panel } = await openPanel([airFilter]);

    setDate("完成日期", day);

    expect(screen.getByLabelText("完成日期")).toHaveAccessibleDescription(
      message,
    );
    expect(panel).not.toHaveTextContent("下一次到期日：");
    expect(confirm()).toBeDisabled();
  });

  it("says that a one-time reminder will be done", async () => {
    const { panel } = await openPanel([
      reminderOn(TODAY, {
        title: "換護照",
        kind: "one_time",
        recurrenceMode: null,
        intervalValue: null,
        intervalUnit: null,
        nextDueDate: "2026-04-12",
      }),
    ]);

    expect(panel).toHaveTextContent("完成後狀態會變為「已完成」");
  });
});

describe("when the next period is overdue too", () => {
  it("shows that, and takes another date in the same step", async () => {
    const { server, panel } = await openPanel([rent]);
    expect(panel).toHaveTextContent("下一次到期日：2026/04/01（三）");
    expect(within(panel).getByText("逾期 9 天")).toBeInTheDocument();

    setDate("下一次到期日", "2026-05-05");
    expect(within(panel).queryByText(/逾期 \d/)).not.toBeInTheDocument();
    await userEvent.click(confirm());

    expect(await screen.findByText("下一次 5/5（二）")).toBeInTheDocument();
    expect(server.requests[0]!.body).toEqual({
      completedOn: TODAY,
      expectedDueDate: "2026-03-01",
      nextDueDate: "2026-05-05",
    });
  });

  it("does not take a date that is not later than this one", async () => {
    await openPanel([rent]);

    setDate("下一次到期日", "2026-03-01");

    expect(screen.getByLabelText("下一次到期日")).toHaveAccessibleDescription(
      expect.stringContaining("下一次到期日要晚於這次的到期日"),
    );
    expect(confirm()).toBeDisabled();
  });

  it("sends no date when the computed one is kept", async () => {
    const { server } = await openPanel([rent]);

    await userEvent.click(confirm());

    await screen.findByText("已完成「繳房租」");
    expect(server.requests[0]!.body).not.toHaveProperty("nextDueDate");
  });
});

describe("the panel and the page", () => {
  it("Esc returns the focus to the button", async () => {
    const { panel } = await openPanel([rent]);

    await userEvent.keyboard("{Escape}");

    expect(panel).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "改日期完成「繳房租」" }),
      ).toHaveFocus(),
    );
  });

  it("moves the focus to the next reminder after completing", async () => {
    await openPanel(
      [
        airFilter,
        reminderOn(TODAY, { ...airFilter, id: "b", title: "換濾芯" }),
      ],
      "洗冷氣濾網",
    );

    await userEvent.click(confirm());
    await screen.findByText("已完成「洗冷氣濾網」");

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "換濾芯" })).toHaveFocus(),
    );
  });

  it("is closed when the user comes back from another page", async () => {
    // What Next.js does with a page the user leaves.
    const page = (mode: "visible" | "hidden") => (
      <QueryClientProvider client={queryClient}>
        <Toaster>
          <Activity mode={mode}>{view}</Activity>
        </Toaster>
      </QueryClientProvider>
    );
    serveReminders(api, [rent]);
    const { queryClient, rerender } = renderWithQuery(null);
    rerender(page("visible"));
    await userEvent.click(
      await screen.findByRole("button", { name: "改日期完成「繳房租」" }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
