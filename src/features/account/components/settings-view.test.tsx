// @vitest-environment jsdom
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

import { RemindersView } from "@/features/reminders/components/reminders-view";
import type { ReminderDto } from "@/features/reminders/types";
import { reminderDto } from "@/test/api/test-reminder-dto";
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
  leadDaysDefault: 7,
  emailPaused: false,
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
  return screen.findByRole("switch", { name: "暫停全部 Email" });
}

describe("SettingsView", () => {
  it("shows the skeleton, then the Google email that cannot be changed, the about link and the account", async () => {
    renderWithQuery(<SettingsView />);
    expect(screen.getByRole("status")).toHaveTextContent("載入設定中");

    const email = await screen.findByRole("region", { name: "Email 每日摘要" });
    expect(within(email).getByText("ming@example.com")).toBeInTheDocument();
    expect(
      within(email).getByText(
        "通知信只會寄到你登入用的 Google 信箱，無法更改。",
      ),
    ).toBeInTheDocument();
    // Shown as text, never as a field to edit.
    expect(within(email).queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      within(email).getByRole("combobox", { name: "預設提前天數" }),
    ).toHaveValue("7");

    const about = screen.getByRole("region", { name: "關於" });
    expect(
      within(about).getByRole("link", { name: "產品用途與資料使用原則" }),
    ).toHaveAttribute("href", "/about");

    const account = screen.getByRole("region", { name: "帳號" });
    expect(within(account).getByText("王小明")).toBeInTheDocument();
    expect(
      within(account).getByRole("button", { name: "登出" }),
    ).toBeInTheDocument();
    // Account deletion comes in week 6: no button until it works.
    expect(screen.queryByText(/刪除帳號/)).not.toBeInTheDocument();
  });

  it("offers a retry when the settings fail to load", async () => {
    api.use(http.get("/api/me/settings", () => HttpResponse.error()));
    renderWithQuery(<SettingsView />);

    expect(await screen.findByRole("alert")).toHaveTextContent("連線失敗");

    api.resetHandlers();
    api.use(http.get("/api/me/settings", () => HttpResponse.json(SETTINGS)));
    await userEvent.click(screen.getByRole("button", { name: "再試一次" }));

    expect(
      await screen.findByRole("switch", { name: "暫停全部 Email" }),
    ).toBeInTheDocument();
  });

  it("US-17-AC1 pauses all email from the settings page", async () => {
    const toggle = await loaded();
    expect(toggle).toHaveAttribute("aria-checked", "false");

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(toggle).toHaveAccessibleDescription(
      "暫停中：不會寄任何摘要信，站內狀態照常顯示。",
    );
    expect(await screen.findByText("已暫停全部 Email")).toBeInTheDocument();
    expect(patches).toEqual([{ emailPaused: true }]);
  });

  it("resumes email when paused", async () => {
    settingsReturn({ emailPaused: true });
    const toggle = await loaded();
    expect(toggle).toHaveAttribute("aria-checked", "true");

    await userEvent.click(toggle);

    expect(await screen.findByText("已恢復寄送 Email")).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(patches).toEqual([{ emailPaused: false }]);
  });

  it("shows the change at once and disables the controls until it is saved", async () => {
    api.use(
      http.patch("/api/me/settings", async () => {
        await delay(50);
        return HttpResponse.json({ ...SETTINGS, emailPaused: true });
      }),
    );
    const toggle = await loaded();

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(toggle).toBeDisabled();
    expect(screen.getByRole("combobox")).toBeDisabled();
    expect(await screen.findByText("已暫停全部 Email")).toBeInTheDocument();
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

  it("puts the default lead days back when saving fails", async () => {
    changesFail();
    await loaded();
    const select = screen.getByRole("combobox", { name: "預設提前天數" });

    await userEvent.selectOptions(select, "1 個月");

    expect(await screen.findByText("設定沒有儲存")).toBeInTheDocument();
    expect(select).toHaveValue("7");
  });

  it("explains when and what the daily digest sends", async () => {
    await loaded();

    expect(
      screen.getByText(/每天早上 8～9\s*點之間，彙整當天需要提醒的項目/),
    ).toHaveTextContent(
      "到期前的提前天數當天、到期當天、逾期第 1 天、逾期第 8 天，之後不再寄信",
    );
  });
});

describe("SettingsView last digest", () => {
  it("says no digest has been sent yet", async () => {
    await loaded();

    expect(
      screen.getByText("還沒有寄過摘要信。有需要提醒的項目時才會寄出。"),
    ).toBeInTheDocument();
  });

  it.each<[DigestStatus, string]>([
    ["pending", "12/14（一）等待寄出"],
    ["accepted", "12/14（一）已送出"],
    ["failed", "12/14（一）沒有寄出，請直接在站內查看需處理的項目。"],
    [
      "skipped",
      "12/14（一）未寄出：寄出前提醒都已處理，或你暫停了全部 Email。",
    ],
  ])("says when the latest digest is %s", async (status, text) => {
    settingsReturn({ lastDigest: { date: "2026-12-14", status } });
    await loaded();

    const email = screen.getByRole("region", { name: "Email 每日摘要" });
    expect(within(email).getByText(text)).toBeInTheDocument();
  });

  it("adds the year to a digest from another year", async () => {
    settingsReturn({ lastDigest: { date: "2025-12-31", status: "accepted" } });
    await loaded();

    expect(screen.getByText("2025/12/31（三）已送出")).toBeInTheDocument();
  });
});

describe("Changing the default lead days", () => {
  // Due in 20 days: normal with N = 7, due soon with N = 30. The server
  // computes the status, so the list it returns follows the stored N.
  function rent(): ReminderDto {
    return reminderDto({
      id: "00000000-0000-4000-8000-000000000099",
      title: "繳房租",
      nextDueDate: "2027-01-04",
      status:
        stored.leadDaysDefault >= 20
          ? { status: "due_soon", daysLeft: 20 }
          : { status: "normal", daysLeft: 20 },
    });
  }

  it("updates the statuses on the dashboard once saved", async () => {
    api.use(
      http.get("/api/reminders", () => HttpResponse.json({ items: [rent()] })),
    );
    renderWithQuery(
      <>
        <SettingsView />
        <RemindersView leadDaysDefault={7} />
      </>,
    );
    const row = await screen.findByRole("listitem");
    expect(within(row).getByText("正常")).toBeInTheDocument();

    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "預設提前天數" }),
      "1 個月",
    );

    expect(
      await screen.findByText("預設提前天數已改為「1 個月」"),
    ).toBeInTheDocument();
    // Due soon moves the reminder to another group, so look for it again.
    const badge = await screen.findByText("20 天後到期");
    expect(badge.closest("li")).toHaveTextContent("繳房租");
    expect(badge.closest("li")).not.toHaveTextContent("正常");
    expect(patches).toEqual([{ leadDaysDefault: 30 }]);
  });
});
