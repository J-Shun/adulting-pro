// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import { DeleteAccountDialog } from "./delete-account-dialog";

const { signInSocial } = vi.hoisted(() => ({ signInSocial: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { social: signInSocial } },
}));

const api = mockApi();

let intents: number;

beforeEach(() => {
  vi.resetAllMocks();
  intents = 0;
  api.use(
    http.post("/api/me/deletion-intent", () => {
      intents += 1;
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

async function openDialog() {
  renderWithQuery(<DeleteAccountDialog email="ming@example.com" />);
  await userEvent.click(screen.getByRole("button", { name: "刪除帳號" }));
  return screen.getByRole("alertdialog", { name: "要刪除帳號嗎？" });
}

describe("DeleteAccountDialog", () => {
  it("says what is deleted, including the LINE link, that it cannot be undone, and that LINE keeps sent digests", async () => {
    const dialog = await openDialog();

    expect(dialog).toHaveTextContent(
      /提醒、完成紀錄、每日摘要與寄送紀錄、LINE\s*連結.*無法復原/,
    );
    expect(dialog).toHaveTextContent(
      /已送到 LINE 的每日摘要會留在你的聊天紀錄裡，本站無法收回/,
    );
    expect(dialog).toHaveTextContent("5 分鐘內重新以 Google");
  });

  it("does nothing on cancel", async () => {
    const dialog = await openDialog();

    await userEvent.click(within(dialog).getByRole("button", { name: "取消" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(intents).toBe(0);
    expect(signInSocial).not.toHaveBeenCalled();
  });

  it("opens the 5 minutes, then signs in with the same Google account again", async () => {
    signInSocial.mockReturnValue(new Promise(() => {}));
    const dialog = await openDialog();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "確認刪除" }),
    );

    expect(
      await within(dialog).findByRole("button", { name: "正在前往 Google…" }),
    ).toBeDisabled();
    expect(intents).toBe(1);
    expect(signInSocial).toHaveBeenCalledExactlyOnceWith({
      provider: "google",
      loginHint: "ming@example.com",
      callbackURL: "/settings/delete-account",
      errorCallbackURL: "/settings/delete-account?google=failed",
    });
  });

  it("stays open with the reason when the server says no", async () => {
    api.use(
      http.post("/api/me/deletion-intent", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "伺服器發生錯誤" } },
          { status: 500 },
        ),
      ),
    );
    const dialog = await openDialog();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "確認刪除" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "伺服器發生錯誤",
    );
    expect(signInSocial).not.toHaveBeenCalled();
    expect(
      within(dialog).getByRole("button", { name: "確認刪除" }),
    ).toBeEnabled();
  });

  it("stays open with the reason when Google cannot be reached", async () => {
    signInSocial.mockResolvedValue({ error: { message: "offline" } });
    const dialog = await openDialog();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "確認刪除" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "無法連線到 Google 登入",
    );
  });

  it("passes axe", async () => {
    await openDialog();
    await expectNoSeriousA11yIssues();
  });

  it("closes on Esc and returns the focus to its button", async () => {
    await openDialog();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "刪除帳號" })).toHaveFocus();
    expect(intents).toBe(0);
  });
});
