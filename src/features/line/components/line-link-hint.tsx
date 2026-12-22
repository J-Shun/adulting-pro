"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import Link from "next/link";

import { settingsQuery } from "@/features/account/api";
import type { SettingsResponse } from "@/features/account/types";
import type { ReminderDto } from "@/features/reminders/types";

/**
 * Whether a digest would have something to send for the user: an active
 * reminder with "列入每日摘要" on, including ones that still need setup, so
 * the hint shows right after a Starter Pack.
 */
export function hasDigestReminders(items: readonly ReminderDto[]): boolean {
  return items.some(
    (item) => item.lifecycle === "active" && item.digestEnabled,
  );
}

const HINT_TEXT = {
  unlinked: "尚未連結 LINE，不會收到每日摘要",
  not_friend: "尚未加入 LINE 官方帳號好友（或已封鎖），不會收到每日摘要",
} as const;

/**
 * The dashboard's line under the action bar (UI spec 4.1, US-26-AC5): no
 * digest can reach the user, who has not paused it and has reminders it
 * would list. It cannot be dismissed; pausing the digest hides it.
 */
export function LineLinkHint({ items }: { items: readonly ReminderDto[] }) {
  const { data: settings } = useQuery(settingsQuery);
  if (
    settings === undefined ||
    settings.digestPaused ||
    settings.line.status === "linked" ||
    !hasDigestReminders(items)
  ) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-accent px-4 py-3">
      <p className="flex items-start gap-2">
        <CircleAlertIcon
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-accent-foreground"
        />
        {HINT_TEXT[settings.line.status]}
      </p>
      <Link
        href="/settings"
        className="font-semibold text-accent-foreground underline underline-offset-4 hover:text-foreground"
      >
        前往設定
      </Link>
    </div>
  );
}

/**
 * The line a Starter Pack's result toast adds about the digest (UI spec
 * 4.3): it goes through LINE, and what is missing for it to arrive. The
 * way to settings is the hint above, which stays after the toast is gone.
 * None while the settings are unknown or the digest is paused.
 */
export function lineDigestNote(
  settings: SettingsResponse | undefined,
): string | undefined {
  if (settings === undefined || settings.digestPaused) return undefined;
  switch (settings.line.status) {
    case "linked":
      return "每日摘要會透過 LINE 推送。";
    case "not_friend":
      return "每日摘要會透過 LINE 推送，加入官方帳號好友後才會收到。";
    case "unlinked":
      return "每日摘要會透過 LINE 推送，到設定連結 LINE 後才會收到。";
  }
}
