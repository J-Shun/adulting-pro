import {
  ClockIcon,
  MessageCircleCheckIcon,
  MessageCircleIcon,
  MessageCircleOffIcon,
  MessageCircleWarningIcon,
  type LucideIcon,
} from "lucide-react";

import { formatShortDate } from "@/lib/date-format";
import type { CalendarDay } from "@/lib/date";
import { cn } from "@/lib/utils";

import type { DigestStatus, LastDigest } from "../types";

const STATUS_TEXT: Record<
  DigestStatus,
  { icon: LucideIcon; text: string; failed?: true }
> = {
  pending: { icon: ClockIcon, text: "等待推送" },
  // The provider took the message; whether it arrived is not known.
  accepted: { icon: MessageCircleCheckIcon, text: "已送出" },
  failed: {
    icon: MessageCircleWarningIcon,
    text: "沒有送出，請直接在站內查看需處理的項目。",
    failed: true,
  },
  skipped: {
    icon: MessageCircleOffIcon,
    text: "未推送：推送前提醒都已處理，或你暫停了每日摘要、解除連結或封鎖了官方帳號。",
  },
};

/** How the latest digest ended, as icon and text (UI spec 4.6). */
export function LastDigestStatus({
  lastDigest,
  today,
}: {
  lastDigest: LastDigest | null;
  today: CalendarDay;
}) {
  if (lastDigest === null) {
    return (
      <StatusLine icon={MessageCircleIcon}>
        還沒有推送過每日摘要。有需要提醒的項目時才會推送。
      </StatusLine>
    );
  }

  const { icon, text, failed } = STATUS_TEXT[lastDigest.status];
  return (
    <StatusLine icon={icon} failed={failed}>
      {formatShortDate(lastDigest.date, today)}
      {text}
    </StatusLine>
  );
}

function StatusLine({
  icon: Icon,
  failed,
  children,
}: {
  icon: LucideIcon;
  failed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <p className={cn("flex items-start gap-2", failed && "text-destructive")}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
