"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageCircleWarningIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useAskForFilter } from "@/features/reminders/filter-request";
import type { CalendarDay } from "@/lib/date";

import { digestAlertQuery } from "../api";

/**
 * Tells the signed-in user that today's digest was not sent, even
 * after the 11:00 retry (UI spec 3.4, US-16-AC3). Shown on every signed-in
 * page until closed; closing lasts until the page is reloaded, so nothing
 * is stored in the browser.
 */
export function DigestFailureBanner() {
  // A failed check shows nothing: this notice is a hint, not the only way
  // to see what needs doing.
  const { data } = useQuery(digestAlertQuery);
  const [dismissed, setDismissed] = useState<CalendarDay | null>(null);
  const askForFilter = useAskForFilter();

  const failedDate = data?.failedDigestDate ?? null;
  const show = failedDate !== null && failedDate !== dismissed;

  function dismiss() {
    setDismissed(failedDate);
    // The close button is about to disappear: give the focus to the page's
    // heading, so keyboard and screen reader users stay at the top.
    const heading = document.querySelector<HTMLElement>("main h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }

  return (
    // Always present, so screen readers announce the notice when it appears.
    <div role="status" className="empty:hidden">
      {show && (
        <div className="mx-auto mt-4 flex w-full max-w-3xl px-4 md:mt-6 md:px-6">
          <div className="flex w-full items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
            <MessageCircleWarningIcon
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-destructive"
            />
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
              <p>今天的 LINE 摘要沒有送出，請直接在站內查看需處理的項目。</p>
              <Button asChild variant="outline" size="sm">
                <Link
                  href="/dashboard"
                  onClick={() => askForFilter("needs_attention")}
                >
                  查看需處理項目
                </Link>
              </Button>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="關閉提示"
              onClick={dismiss}
            >
              <XIcon aria-hidden />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
