// @vitest-environment jsdom
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiError,
  reminderOn,
  serveReminders,
} from "@/test/api/test-reminder-server";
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

const monthly = (title: string, nextDueDate: string) =>
  reminderOn(TODAY, {
    title,
    nextDueDate,
    anchorDay: Number(nextDueDate.slice(-2)),
  });

const rent = monthly("繳房租", "2026-04-07");
const insurance = monthly("繳保費", "2026-04-08");
const water = monthly("繳水費", "2026-04-09");

async function renderList(items: ReminderDto[]) {
  const server = serveReminders(api, items);
  renderWithQuery(<RemindersView />);
  await screen.findByRole("heading", { name: items[0]!.title });
  return server;
}

const completeButton = (title: string) =>
  screen.getByRole("button", { name: `完成「${title}」` });
const confirm = () => screen.getByRole("button", { name: "確認完成" });

// Both presses: the button of the row, then the one in the panel.
async function completeNow(title: string) {
  await userEvent.click(completeButton(title));
  await userEvent.click(confirm());
}

const title = (name: string) => screen.getByRole("heading", { name });
const group = (name: string) => screen.getByRole("region", { name });

// Answers "complete" requests with `error` from now on.
function completeFails(
  answer: () => Response | Promise<Response>,
  id = ":id",
  once = false,
) {
  api.use(http.post(`/api/reminders/${id}/complete`, answer, { once }));
}

// The list as it is stays on screen, with nothing to correct it.
function listStopsAnswering() {
  api.use(http.get("/api/reminders", () => delay("infinite")));
}

describe("completing today", () => {
  it("US-07-AC7 offers to undo for 5 seconds, and undoing restores the reminder", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
    const server = await renderList([rent]);

    await completeNow("繳房租");
    expect(await screen.findByText("已完成「繳房租」")).toBeInTheDocument();
    expect(title("繳房租").closest("li")).toHaveTextContent("5/7（四）");

    await userEvent.click(screen.getByRole("button", { name: "復原" }));
    // The date on the sticker, how late it is on the badge.
    await waitFor(() =>
      expect(title("繳房租").closest("li")).toHaveTextContent("4/7（二）"),
    );
    expect(title("繳房租").closest("li")).toHaveTextContent("逾期 3 天");
    await waitFor(() => expect(server.items).toEqual([rent]));

    // Not pressed, the offer ends after 5 seconds.
    await completeNow("繳房租");
    await screen.findByRole("button", { name: "復原" });
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(screen.getByRole("button", { name: "復原" })).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    expect(
      screen.queryByRole("button", { name: "復原" }),
    ).not.toBeInTheDocument();
  });

  it("sends the day and the due date the user saw", async () => {
    const server = await renderList([rent]);

    await completeNow("繳房租");

    await waitFor(() => expect(server.requests).toHaveLength(1));
    expect(server.requests[0]!.body).toEqual({
      completedOn: TODAY,
      expectedDueDate: "2026-04-07",
    });
  });

  it("says so when the next period is overdue too", async () => {
    await renderList([monthly("繳房租", "2026-03-01")]);

    await completeNow("繳房租");

    expect(
      await screen.findByText("下一次 4/1（三）・下一期仍逾期"),
    ).toBeInTheDocument();
  });

  it("moves the reminder before the server has answered", async () => {
    await renderList([rent, insurance]);
    completeFails(() => delay("infinite").then(() => HttpResponse.error()));

    await completeNow("繳房租");

    await waitFor(() =>
      expect(within(group("正常 1 項")).getByText("繳房租")).toBeVisible(),
    );
    expect(screen.queryByText("已完成「繳房租」")).not.toBeInTheDocument();
  });

  it("asks to set up first, except when only the date is missing", async () => {
    await renderList([
      reminderOn(TODAY, { title: "換護照", nextDueDate: null }),
      reminderOn(TODAY, {
        title: "洗冷氣",
        nextDueDate: null,
        recurrenceMode: "completion_based",
      }),
    ]);

    expect(completeButton("換護照")).toBeDisabled();
    expect(completeButton("換護照")).toHaveAccessibleDescription(
      "請先完成設定",
    );

    await completeNow("洗冷氣");
    expect(await screen.findByText("下一次 5/10（日）")).toBeInTheDocument();
  });
});

describe("when completing fails", () => {
  it("puts back only that reminder, and explains", async () => {
    await renderList([rent, insurance]);
    listStopsAnswering();
    completeFails(async () => {
      await delay(100);
      return apiError(409, {
        code: "conflict",
        message: "這個項目的到期日已經變更，請重新確認",
      });
    }, rent.id);

    await completeNow("繳房租");
    await completeNow("繳保費");
    expect(await screen.findByText("無法完成「繳房租」")).toBeInTheDocument();

    expect(
      screen.getByText("這個項目的到期日已經變更，請重新確認"),
    ).toBeInTheDocument();
    expect(within(group("逾期 1 項")).getByText("繳房租")).toBeVisible();
    expect(within(group("正常 1 項")).getByText("繳保費")).toBeVisible();
    // Trying the same again would not help.
    expect(
      screen.queryByRole("button", { name: "再試一次" }),
    ).not.toBeInTheDocument();
  });

  it("offers to try again after a connection problem", async () => {
    const server = await renderList([rent]);
    completeFails(() => HttpResponse.error(), rent.id, true);

    await completeNow("繳房租");
    await userEvent.click(
      await screen.findByRole("button", { name: "再試一次" }),
    );

    expect(await screen.findByText("已完成「繳房租」")).toBeInTheDocument();
    expect(server.requests).toHaveLength(1);
  });

  it("returns to the completed state when undoing fails", async () => {
    await renderList([rent]);
    listStopsAnswering();
    api.use(
      http.post("/api/reminders/:id/undo", () =>
        apiError(409, {
          code: "conflict",
          message: "這個項目在完成後已經變更，無法復原",
        }),
      ),
    );
    await completeNow("繳房租");
    await userEvent.click(await screen.findByRole("button", { name: "復原" }));

    expect(await screen.findByText("無法復原「繳房租」")).toBeInTheDocument();
    expect(within(group("正常 1 項")).getByText("繳房租")).toBeVisible();
  });
});

describe("completing several in a row", () => {
  it("does not let a fresh list undo one that is still on its way", async () => {
    await renderList([rent, insurance]);
    // Both on their way at once; the first one is answered first.
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    api.use(
      http.post("/api/reminders/:id/complete", async ({ params }) => {
        await (params.id === insurance.id ? second : first).promise;
        return undefined; // Falls through to the server above.
      }),
    );

    await completeNow("繳房租");
    await completeNow("繳保費");
    first.resolve();
    await screen.findByText("已完成「繳房租」");
    await act(() => delay(50));

    expect(screen.queryByText("已完成「繳保費」")).not.toBeInTheDocument();
    expect(within(group("正常 2 項")).getByText("繳保費")).toBeVisible();

    second.resolve();
    expect(await screen.findByText("已完成「繳保費」")).toBeInTheDocument();
  });
});

describe("pressing twice", () => {
  // Still overdue afterwards, so the row and its button stay in place.
  const longOverdue = monthly("繳房租", "2026-01-01");

  it("completes one period when both presses come at once", async () => {
    const server = await renderList([longOverdue]);
    await userEvent.click(completeButton("繳房租"));

    act(() => {
      const button = confirm();
      button.click();
      button.click();
    });

    await screen.findByText("已完成「繳房租」");
    expect(server.requests).toHaveLength(1);
  });

  it("does not open the panel again while the request is on its way", async () => {
    const server = await renderList([longOverdue]);
    let calls = 0;
    const answer = Promise.withResolvers<void>();
    api.use(
      http.post("/api/reminders/:id/complete", async () => {
        calls++;
        await answer.promise;
        return undefined; // Falls through to the server above.
      }),
    );

    act(() => completeButton("繳房租").focus());
    await userEvent.keyboard("{Enter}{Enter}");
    await waitFor(() =>
      expect(completeButton("繳房租")).toHaveAttribute("aria-disabled", "true"),
    );
    await waitFor(() => expect(completeButton("繳房租")).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    answer.resolve();
    await screen.findByText("已完成「繳房租」");
    expect(calls).toBe(1);
    expect(server.items[0]).toMatchObject({ nextDueDate: "2026-02-01" });
    expect(completeButton("繳房租")).toHaveFocus();
  });

  it("ignores the second click of a double click", async () => {
    await renderList([rent]);

    await userEvent.dblClick(completeButton("繳房租"));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("needs a second press of Enter, not a long one", async () => {
    const server = await renderList([rent]);
    act(() => completeButton("繳房租").focus());

    // ">3" holds the key: one press, then repeats.
    await userEvent.keyboard("{Enter>3/}");

    expect(confirm()).toHaveFocus();
    expect(server.requests).toEqual([]);
  });
});

describe("focus after completing", () => {
  async function completeByKeyboard(name: string) {
    act(() => completeButton(name).focus());
    await userEvent.keyboard("{Enter}{Enter}");
    await screen.findByText(`已完成「${name}」`);
  }

  it("goes to the next reminder of the group", async () => {
    await renderList([rent, insurance, water]);

    await completeByKeyboard("繳保費");

    expect(title("繳水費")).toHaveFocus();
  });

  it("goes to the previous one from the last", async () => {
    await renderList([rent, insurance]);

    await completeByKeyboard("繳保費");

    expect(title("繳房租")).toHaveFocus();
  });

  it("goes to 新增提醒 when the group is gone", async () => {
    await renderList([rent]);

    await completeByKeyboard("繳房租");

    expect(screen.getByRole("button", { name: "新增提醒" })).toHaveFocus();
  });

  it("returns to the reminder after undoing", async () => {
    await renderList([rent, insurance]);
    await completeByKeyboard("繳房租");

    await userEvent.click(screen.getByRole("button", { name: "復原" }));

    await waitFor(() => expect(title("繳房租")).toHaveFocus());
    expect(within(group("逾期 2 項")).getByText("繳房租")).toBeVisible();
  });
});
