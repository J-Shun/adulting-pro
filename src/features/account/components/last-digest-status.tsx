import {
  ClockIcon,
  MailCheckIcon,
  MailIcon,
  MailMinusIcon,
  MailWarningIcon,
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
  pending: { icon: ClockIcon, text: "等待寄出" },
  // The provider took the email; whether it arrived is not known.
  accepted: { icon: MailCheckIcon, text: "已送出" },
  failed: {
    icon: MailWarningIcon,
    text: "沒有寄出，請直接在站內查看需處理的項目。",
    failed: true,
  },
  skipped: {
    icon: MailMinusIcon,
    text: "未寄出：寄出前提醒都已處理，或你暫停了全部 Email。",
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
      <StatusLine icon={MailIcon}>
        還沒有寄過摘要信。有需要提醒的項目時才會寄出。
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
