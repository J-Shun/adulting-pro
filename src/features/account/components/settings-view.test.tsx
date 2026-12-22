// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ComponentProps } from "react";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { UpdateSettingsInput } from "../schemas";
import type { DigestStatus, SettingsResponse } from "../types";
import { SettingsView } from "./settings-view";

vi.mock("next/link", () => ({
  default: (props: ComponentProps<"a">) => <a {...props} />,
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: vi.fn() } }));

const api = mockApi();

// 2026-12-15 (Tue) in Taipei. Only Date is faked, so user-event still runs.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T04:00:00Z"));
});

afterAll(() => {
  vi.useRealTimers();
});

const SETTINGS: SettingsResponse = {
  name: "王小明",
  email: "ming@example.com",
  digestPaused: false,
  line: { status: "linked", linkedOn: "2026-12-01" },
  addFriendUrl: "https://line.me/R/ti/p/%40123abcde",
  lastDigest: null,
};

let stored: SettingsResponse;
let patches: UpdateSettingsInput[];

beforeEach(() => {
  stored = { ...SETTINGS };
  patches = [];
  api.use(
    http.get("/api/me/settings", () => HttpResponse.json(stored)),
    http.patch("/api/me/settings", async ({ request }) => {
      const patch = (await request.json()) as UpdateSettingsInput;
      patches.push(patch);
      stored = { ...stored, ...patch };
      return HttpResponse.json(stored);
    }),
  );
});

function settingsReturn(overrides: Partial<SettingsResponse>) {
  stored = { ...SETTINGS, ...overrides };
}

function changesFail() {
  api.use(
    http.patch("/api/me/settings", () =>
      HttpResponse.json(
        { error: { code: "internal_error", message: "伺服器發生錯誤" } },
        { status: 500 },
      ),
    ),
  );
}

async function loaded() {
  renderWithQuery(<SettingsView />);
  return screen.findByRole("switch", { name: "暫停每日摘要" });
}

describe("SettingsView", () => {
  it("shows the skeleton, then the LINE digest, the about link and the account", async () => {
    renderWithQuery(<SettingsView />);
    expect(screen.getByRole("status")).toHaveTextContent("載入設定中");

    const digest = await screen.findByRole("region", { name: "LINE 每日摘要" });
    // The digest goes to LINE: no email address is shown or asked for.
    expect(
      within(digest).queryByText("ming@example.com"),
    ).not.toBeInTheDocument();
    expect(within(digest).queryByRole("textbox")).not.toBeInTheDocument();
    // Each reminder sets its own lead days: there is no global one here.
    expect(within(digest).queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByText(/預設提前天數/)).not.toBeInTheDocument();

    const about = screen.getByRole("region", { name: "關於" });
    expect(
      within(about).getByRole("link", { name: "產品用途與資料使用原則" }),
    ).toHaveAttribute("href", "/about");

    const account = screen.getByRole("region", { name: "帳號" });
    expect(within(account).getByText("王小明")).toBeInTheDocument();
    expect(
      within(account).getByRole("button", { name: "登出" }),
    ).toBeInTheDocument();
    expect(
      within(account).getByRole("button", { name: "刪除帳號" }),
    ).toBeInTheDocument();
  });

  it("offers a retry when the settings fail to load", async () => {
    api.use(http.get("/api/me/settings", () => HttpResponse.error()));
    renderWithQuery(<SettingsView />);

    expect(await screen.findByRole("alert")).toHaveTextContent("連線失敗");

    api.resetHandlers();
    api.use(http.get("/api/me/settings", () => HttpResponse.json(SETTINGS)));
    await userEvent.click(screen.getByRole("button", { name: "再試一次" }));

    expect(
      await screen.findByRole("switch", { name: "暫停每日摘要" }),
    ).toBeInTheDocument();
  });

  it("US-17-AC1 pauses the daily digest from the settings page", async () => {
    const toggle = await loaded();
    expect(toggle).toHaveAttribute("aria-checked", "false");

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(toggle).toHaveAccessibleDescription(
      "暫停中：不會推送每日摘要，站內狀態照常顯示。",
    );
    expect(await screen.findByText("已暫停每日摘要")).toBeInTheDocument();
    expect(patches).toEqual([{ digestPaused: true }]);
  });

  it("resumes the daily digest when paused", async () => {
    settingsReturn({ digestPaused: true });
    const toggle = await loaded();
    expect(toggle).toHaveAttribute("aria-checked", "true");

    await userEvent.click(toggle);

    expect(await screen.findByText("已恢復每日摘要")).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(patches).toEqual([{ digestPaused: false }]);
  });

  it("shows the change at once and disables the switch until it is saved", async () => {
    // Saved only when the test says so: a fixed delay can run out first on a
    // busy machine.
    const saved = Promise.withResolvers<void>();
    api.use(
      http.patch("/api/me/settings", async () => {
        await saved.promise;
        return HttpResponse.json({ ...SETTINGS, digestPaused: true });
      }),
    );
    const toggle = await loaded();

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(toggle).toBeDisabled();
    saved.resolve();
    expect(await screen.findByText("已暫停每日摘要")).toBeInTheDocument();
    expect(toggle).toBeEnabled();
  });

  it("puts the switch back and says why when saving fails", async () => {
    changesFail();
    const toggle = await loaded();

    await userEvent.click(toggle);

    expect(await screen.findByText("設定沒有儲存")).toBeInTheDocument();
    expect(screen.getByText("伺服器發生錯誤")).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("explains when and what the daily digest sends on LINE", async () => {
    await loaded();

    const text = screen.getByText(/每天早上 8～9\s*點之間，在 LINE/);
    expect(text).toHaveTextContent(
      "到期前的提前天數當天、到期當天、逾期第 1 天、逾期第 8 天，之後不再推送",
    );
    expect(text).toHaveTextContent("通知只顯示件數與日期，不顯示項目名稱。");
  });
});

describe("SettingsView last digest", () => {
  it("says no digest has been sent yet", async () => {
    await loaded();

    expect(
      screen.getByText("還沒有推送過每日摘要。有需要提醒的項目時才會推送。"),
    ).toBeInTheDocument();
  });

  it.each<[DigestStatus, string]>([
    ["pending", "12/14（一）等待推送"],
    ["accepted", "12/14（一）已送出"],
    ["failed", "12/14（一）沒有送出，請直接在站內查看需處理的項目。"],
    [
      "skipped",
      "12/14（一）未推送：推送前提醒都已處理，或你暫停了每日摘要、解除連結或封鎖了官方帳號。",
    ],
  ])("says when the latest digest is %s", async (status, text) => {
    settingsReturn({ lastDigest: { date: "2026-12-14", status } });
    await loaded();

    const digest = screen.getByRole("region", { name: "LINE 每日摘要" });
    expect(within(digest).getByText(text)).toBeInTheDocument();
  });

  it("adds the year to a digest from another year", async () => {
    settingsReturn({ lastDigest: { date: "2025-12-31", status: "accepted" } });
    await loaded();

    expect(screen.getByText("2025/12/31（三）已送出")).toBeInTheDocument();
  });

  it("passes axe, loading and loaded", async () => {
    renderWithQuery(<SettingsView />);
    await expectNoSeriousA11yIssues();
    await screen.findByRole("switch", { name: "暫停每日摘要" });
    await expectNoSeriousA11yIssues();
  });
});
