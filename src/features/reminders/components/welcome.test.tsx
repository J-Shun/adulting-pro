// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { WELCOME_SUMMARY } from "@/features/account/welcome";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import { RemindersView } from "./reminders-view";

const api = mockApi();

/** An empty list, and a count of the calls that record the welcome. */
function serveNewUser() {
  const state = { welcomeSeen: 0 };
  api.use(
    http.get("/api/reminders", () => HttpResponse.json({ items: [] })),
    http.post("/api/me/welcome-seen", () => {
      state.welcomeSeen += 1;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return state;
}

const WELCOME = "歡迎使用超越初級大人";

const findWelcome = () => screen.findByRole("dialog", { name: WELCOME });

describe("welcome dialog", () => {
  it("US-01-AC2 welcomes a first sign-in, with the Starter Pack first and 先自己看看 second", async () => {
    const state = serveNewUser();
    renderWithQuery(<RemindersView showWelcome />);

    const dialog = await findWelcome();
    expect(dialog).toHaveAccessibleDescription(WELCOME_SUMMARY.join(""));
    const link = within(dialog).getByRole("link", { name: /了解更多/ });
    expect(link).toHaveAttribute("href", "/about");
    expect(link).toHaveAttribute("target", "_blank");
    const primary = within(dialog).getByRole("button", {
      name: "用 Starter Pack 快速開始",
    });
    expect(primary).toHaveFocus();
    expect(
      within(dialog).getByRole("button", { name: "先自己看看" }),
    ).toBeInTheDocument();
    // Recorded as soon as it shows, once.
    await waitFor(() => expect(state.welcomeSeen).toBe(1));

    // The Starter Pack starts in the same dialog.
    await userEvent.click(primary);
    expect(
      screen.getByRole("dialog", { name: "台灣生活 Starter Pack" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3 })).toHaveAccessibleName(
      "第 1 題，共 4 題你目前租屋嗎？",
    );
  });

  it("US-01-AC3 closes on 先自己看看, the close button or Esc, and does not come back", async () => {
    const closers = [
      () => userEvent.click(screen.getByRole("button", { name: "先自己看看" })),
      () => userEvent.click(screen.getByRole("button", { name: "關閉" })),
      () => userEvent.keyboard("{Escape}"),
    ];
    for (const close of closers) {
      const state = serveNewUser();
      const { unmount } = renderWithQuery(<RemindersView showWelcome />);
      await findWelcome();

      await close();

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "新增提醒" })).toHaveFocus();
      expect(state.welcomeSeen).toBe(1);
      unmount();
    }

    // The next sign-in: the server says it has been seen.
    serveNewUser();
    renderWithQuery(<RemindersView />);
    await screen.findByText("還沒有任何提醒");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /歡迎/ }),
    ).not.toBeInTheDocument();
  });

  it("US-01-AC4 after skipping, offers the Starter Pack and a first reminder, and 使用模板 has the pack too", async () => {
    serveNewUser();
    renderWithQuery(<RemindersView showWelcome />);
    await findWelcome();
    await userEvent.click(screen.getByRole("button", { name: "先自己看看" }));

    await userEvent.click(
      screen.getByRole("button", { name: "用 Starter Pack 快速開始" }),
    );
    expect(screen.getByRole("heading", { level: 3 })).toHaveAccessibleName(
      "第 1 題，共 4 題你目前租屋嗎？",
    );
    await userEvent.keyboard("{Escape}");
    expect(
      screen.getByRole("button", { name: "用 Starter Pack 快速開始" }),
    ).toHaveFocus();

    await userEvent.click(
      screen.getByRole("button", { name: "手動新增第一筆提醒" }),
    );
    expect(
      screen.getByRole("dialog", { name: "新增提醒" }),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: "使用模板" }));
    expect(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /台灣生活 Starter Pack/,
      }),
    ).toBeInTheDocument();
    // The settings page, which must not offer the pack, comes in week 4.
  });

  it("passes axe", async () => {
    serveNewUser();
    renderWithQuery(<RemindersView showWelcome />);
    await findWelcome();
    await expectNoSeriousA11yIssues();
  });
});
