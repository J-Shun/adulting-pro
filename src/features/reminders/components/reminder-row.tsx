import { MailIcon, MailXIcon } from "lucide-react";

import type { CalendarDay } from "@/lib/date";
import { formatDueDate } from "@/lib/date-format";

import { scheduleSummary } from "../labels";
import type { ReminderDto } from "../types";
import { StatusBadge } from "./status-badge";

/** One reminder in the list (UI spec 4.2). Renders an <li>. */
export function ReminderRow({
  item,
  today,
}: {
  item: ReminderDto;
  today: CalendarDay;
}) {
  const EmailIcon = item.emailEnabled ? MailIcon : MailXIcon;
  const emailText = item.emailEnabled ? "Email 通知：開" : "Email 通知：關";

  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-card-foreground">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 font-medium wrap-anywhere">{item.title}</h2>
        <StatusBadge status={item.status} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {item.nextDueDate !== null && (
          <span className="text-foreground">
            {formatDueDate(item.nextDueDate, item.status, today)}
          </span>
        )}
        <span>{scheduleSummary(item)}</span>
        {item.category !== null && (
          <span className="wrap-anywhere">{item.category}</span>
        )}
        <span title={emailText}>
          <EmailIcon aria-hidden className="size-4" />
          <span className="sr-only">{emailText}</span>
        </span>
      </div>
    </li>
  );
}
