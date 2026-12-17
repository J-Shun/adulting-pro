// @vitest-environment jsdom
// The dashboard's "尚未連結 LINE" hint (UI spec 4.1, US-26-AC5).
import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import type { SettingsResponse } from "@/features/account/types";
import { RemindersView } from "@/features/reminders/components/reminders-view";
import type { ReminderDto } from "@/features/reminders/types";
import { reminderDto } from "@/test/api/test-reminder-dto";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import { hasDigestReminders, lineDigestNote } from "./line-link-hint";

vi.mock("next/link", () => ({
  default: (props: ComponentProps<"a">) => <a {...props} />,
}));

const api = mockApi();

const SETTINGS: SettingsResponse = {
  name: "王小明",
  email: "ming@example.com",
  digestPaused: false,
  line: { status: "unlinked" },
  addFriendUrl: null,
  lastDigest: null,
};

const UNLINKED = "尚未連結 LINE，不會收到每日摘要";

async function dashboard(
  items: ReminderDto[],
  settings: Partial<SettingsResponse> = {},
) {
  api.use(
    http.get("/api/reminders", () => HttpResponse.json({ items })),
    http.get("/api/me/settings", () =>
      HttpResponse.json({ ...SETTINGS, ...settings }),
    ),
  );
  const view = renderWithQuery(<RemindersView />);
  await screen.findByRole("button", { name: "新增提醒" });
  // Both requests have answered once the settings are in the cache.
  await vi.waitFor(() =>
    expect(view.queryClient.getQueryData(["me", "settings"])).toBeDefined(),
  );
  // TanStack Query tells its observers on the next task; let React render
  // what the settings changed.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  return view;
}

describe("LineLinkHint", () => {
  it("US-26-AC5 shows 尚未連結 LINE with a way to settings when unlinked, not paused and with a digest reminder; not once paused", async () => {
    const { unmount } = await dashboard([reminderDto()]);

    const hint = screen.getByText(UNLINKED).parentElement!;
    expect(
      within(hint).getByRole("link", { name: "前往設定" }),
    ).toHaveAttribute("href", "/settings");
    // It cannot be dismissed.
    expect(within(hint).queryByRole("button")).not.toBeInTheDocument();
    await expectNoSeriousA11yIssues();
    unmount();

    await dashboard([reminderDto()], { digestPaused: true });
    expect(screen.queryByText(UNLINKED)).not.toBeInTheDocument();
  });

  it("is not shown once LINE is linked", async () => {
    await dashboard([reminderDto()], {
      line: { status: "linked", linkedOn: "2026-12-01" },
    });

    expect(screen.queryByText(UNLINKED)).not.toBeInTheDocument();
    expect(screen.queryByText("前往設定")).not.toBeInTheDocument();
  });

  it("says a linked account that is not a friend gets no digest", async () => {
    await dashboard([reminderDto()], {
      line: { status: "not_friend", linkedOn: "2026-12-01" },
    });

    expect(
      screen.getByText(
        "尚未加入 LINE 官方帳號好友（或已封鎖），不會收到每日摘要",
      ),
    ).toBeInTheDocument();
  });

  it("is not shown without a reminder the digest would list", async () => {
    await dashboard([
      reminderDto({ digestEnabled: false }),
      reminderDto({ lifecycle: "disabled" }),
    ]);

    expect(screen.queryByText(UNLINKED)).not.toBeInTheDocument();
  });

  it("is not shown while the settings cannot be loaded", async () => {
    api.use(
      http.get("/api/me/settings", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "伺服器發生錯誤" } },
          { status: 500 },
        ),
      ),
      http.get("/api/reminders", () =>
        HttpResponse.json({ items: [reminderDto()] }),
      ),
    );
    renderWithQuery(<RemindersView />);
    await screen.findByRole("button", { name: "新增提醒" });

    expect(screen.queryByText(UNLINKED)).not.toBeInTheDocument();
  });
});

describe("hasDigestReminders", () => {
  it("counts active reminders in the digest, also ones that still need setup", () => {
    expect(hasDigestReminders([])).toBe(false);
    expect(
      hasDigestReminders([
        reminderDto({
          nextDueDate: null,
          status: { status: "needs_setup" },
        }),
      ]),
    ).toBe(true);
    expect(
      hasDigestReminders([
        reminderDto({ lifecycle: "completed" }),
        reminderDto({ digestEnabled: false }),
      ]),
    ).toBe(false);
  });
});

describe("lineDigestNote", () => {
  it("says the digest goes through LINE and what is missing for it to arrive", () => {
    expect(lineDigestNote(undefined)).toBeUndefined();
    expect(lineDigestNote({ ...SETTINGS, digestPaused: true })).toBeUndefined();
    expect(
      lineDigestNote({
        ...SETTINGS,
        line: { status: "linked", linkedOn: "2026-12-01" },
      }),
    ).toBe("每日摘要會透過 LINE 推送。");
    expect(
      lineDigestNote({
        ...SETTINGS,
        line: { status: "not_friend", linkedOn: "2026-12-01" },
      }),
    ).toBe("每日摘要會透過 LINE 推送，加入官方帳號好友後才會收到。");
    expect(lineDigestNote(SETTINGS)).toBe(
      "每日摘要會透過 LINE 推送，到設定連結 LINE 後才會收到。",
    );
  });
});
