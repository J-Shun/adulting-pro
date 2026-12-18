// @vitest-environment jsdom
// The "LINE 每日摘要" section of /settings: link states, unlinking and the
// result of an attempt that came back from LINE (UI spec 4.6).
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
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

import type { LineLinkResult } from "@/features/line/link-result";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { SettingsResponse } from "../types";
import { SettingsView } from "./settings-view";

vi.mock("next/link", () => ({
  default: (props: ComponentProps<"a">) => <a {...props} />,
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: vi.fn() } }));

const api = mockApi();

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T04:00:00Z"));
});

afterAll(() => {
  vi.useRealTimers();
});

const ADD_FRIEND = "https://line.me/R/ti/p/%40123abcde";
const SETTINGS: SettingsResponse = {
  name: "王小明",
  email: "ming@example.com",
  digestPaused: false,
  line: { status: "unlinked" },
  addFriendUrl: ADD_FRIEND,
  lastDigest: null,
};

let stored: SettingsResponse;
let unlinks: number;

beforeEach(() => {
  stored = { ...SETTINGS };
  unlinks = 0;
  window.history.replaceState(null, "", "/settings");
  api.use(
    http.get("/api/me/settings", () => HttpResponse.json(stored)),
    http.delete("/api/me/line", () => {
      unlinks += 1;
      stored = { ...stored, line: { status: "unlinked" } };
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

async function section(
  line: SettingsResponse["line"],
  props: { lineResult?: LineLinkResult } = {},
  overrides: Partial<SettingsResponse> = {},
) {
  stored = { ...SETTINGS, line, ...overrides };
  renderWithQuery(<SettingsView {...props} />);
  return screen.findByRole("region", { name: "LINE 每日摘要" });
}

const LINKED = { status: "linked", linkedOn: "2026-12-01" } as const;
const NOT_FRIEND = { status: "not_friend", linkedOn: "2026-12-01" } as const;

describe("LINE link states", () => {
  it("unlinked: says no digest arrives and links to LINE Login", async () => {
    const line = await section({ status: "unlinked" });

    expect(
      within(line).getByText("尚未連結 LINE，不會收到每日摘要"),
    ).toBeInTheDocument();
    expect(
      within(line).getByRole("link", { name: "連結 LINE" }),
    ).toHaveAttribute("href", "/api/line/link");
    expect(
      within(line).getByText(
        "摘要會留在你的 LINE 聊天紀錄裡；隨時可以解除連結。",
      ),
    ).toBeInTheDocument();
    expect(
      within(line).queryByRole("button", { name: "解除連結" }),
    ).not.toBeInTheDocument();
  });

  it("linked: shows the day it was linked and offers unlinking", async () => {
    const line = await section(LINKED);

    expect(within(line).getByText("已連結 LINE")).toBeInTheDocument();
    expect(
      within(line).getByText("連結日期：2026/12/01（二）"),
    ).toBeInTheDocument();
    expect(
      within(line).getByRole("button", { name: "解除連結" }),
    ).toBeInTheDocument();
    expect(
      within(line).queryByRole("link", { name: "連結 LINE" }),
    ).not.toBeInTheDocument();
  });

  it("US-26-AC4 linked but not a friend: says no digest arrives and links to adding the Official Account", async () => {
    const line = await section(NOT_FRIEND);

    expect(
      within(line).getByText("尚未加入好友（或已封鎖），收不到每日摘要"),
    ).toBeInTheDocument();
    const addFriend = within(line).getByRole("link", {
      name: /加入官方帳號好友/,
    });
    expect(addFriend).toHaveAttribute("href", ADD_FRIEND);
    expect(addFriend).toHaveAttribute("rel", "noopener noreferrer");
    expect(
      within(line).getByRole("button", { name: "解除連結" }),
    ).toBeInTheDocument();
  });

  it("leaves out the add-friend link when the server has no Basic ID", async () => {
    const line = await section(NOT_FRIEND, {}, { addFriendUrl: null });

    expect(
      within(line).queryByRole("link", { name: /加入官方帳號好友/ }),
    ).not.toBeInTheDocument();
  });

  it.each([LINKED, NOT_FRIEND, { status: "unlinked" } as const])(
    "passes axe when %o",
    async (line) => {
      await section(line);
      await expectNoSeriousA11yIssues();
    },
  );
});

describe("unlinking", () => {
  async function openDialog() {
    const line = await section(LINKED);
    await userEvent.click(
      within(line).getByRole("button", { name: "解除連結" }),
    );
    return screen.findByRole("alertdialog", { name: "要解除 LINE 連結嗎？" });
  }

  it("explains what unlinking does before anything is deleted", async () => {
    const dialog = await openDialog();

    expect(dialog).toHaveTextContent("解除後不會再推送每日摘要到這個 LINE。");
    expect(dialog).toHaveTextContent(
      "已收到的訊息會留在 LINE 聊天紀錄裡，本站無法刪除。",
    );
    expect(dialog).toHaveTextContent(
      "你仍是官方帳號的好友，可以自行在 LINE 封鎖或刪除。",
    );
    await expectNoSeriousA11yIssues();

    await userEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(unlinks).toBe(0);
  });

  it("closes the dialog, shows a toast and the unlinked state after confirming", async () => {
    api.use(
      http.delete("/api/me/line", async () => {
        await delay(30);
        unlinks += 1;
        stored = { ...stored, line: { status: "unlinked" } };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const dialog = await openDialog();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "解除連結" }),
    );
    expect(
      within(dialog).getByRole("button", { name: "解除中…" }),
    ).toBeDisabled();

    expect(await screen.findByText("已解除 LINE 連結")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.getByText("尚未連結 LINE，不會收到每日摘要"),
    ).toBeInTheDocument();
    expect(unlinks).toBe(1);
  });

  it("keeps the dialog open and says why when unlinking fails", async () => {
    api.use(
      http.delete("/api/me/line", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "伺服器發生錯誤" } },
          { status: 500 },
        ),
      ),
    );
    const dialog = await openDialog();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "解除連結" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "伺服器發生錯誤",
    );
    expect(screen.getByText("已連結 LINE")).toBeInTheDocument();
  });
});

describe("back from LINE", () => {
  it("shows a toast once after linking and takes the result out of the address", async () => {
    window.history.replaceState(null, "", "/settings?line=linked");

    await section(LINKED, { lineResult: "linked" });

    const toasts = within(screen.getByRole("region", { name: /^通知/ }));
    expect(await toasts.findByText("已連結 LINE")).toBeInTheDocument();
    expect(window.location.search).toBe("");
    expect(screen.queryByText("LINE 沒有連結")).not.toBeInTheDocument();
  });

  it.each<[Exclude<LineLinkResult, "linked">, string]>([
    ["cancelled", "你在 LINE 取消了授權。"],
    ["expired", "連結逾時，請在 10 分鐘內、用同一個瀏覽器完成。"],
    ["failed", "LINE 的驗證沒有通過。"],
    [
      "taken",
      "這個 LINE 已連結到另一個帳號。請改用其他 LINE，或先從那個帳號解除連結。",
    ],
    ["unavailable", "目前無法連結 LINE，請稍後再試。"],
  ])(
    "says LINE was not linked when %s, with a retry",
    async (result, reason) => {
      window.history.replaceState(null, "", `/settings?line=${result}&x=1`);

      const line = await section(
        { status: "unlinked" },
        { lineResult: result },
      );

      const alert = within(line).getByRole("alert");
      expect(alert).toHaveTextContent("LINE 沒有連結");
      expect(alert).toHaveTextContent(reason);
      expect(
        within(alert).getByRole("link", { name: "再試一次" }),
      ).toHaveAttribute("href", "/api/line/link");
      // The retry replaces the usual link button.
      expect(
        within(line).queryByRole("link", { name: "連結 LINE" }),
      ).not.toBeInTheDocument();
      expect(window.location.search).toBe("?x=1");
      await expectNoSeriousA11yIssues();
    },
  );
});
