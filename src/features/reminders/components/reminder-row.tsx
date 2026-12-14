import { MailIcon, MailXIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { CalendarDay } from "@/lib/date";
import { formatDueDate } from "@/lib/date-format";

import { scheduleSummary } from "../labels";
import type { ReminderDto } from "../types";
import type { CompleteVariables } from "../use-complete-reminder";
import { CompleteActions } from "./complete-actions";
import { StatusBadge } from "./status-badge";

/** One reminder in the list (UI spec 4.1). Renders an <li>. */
export function ReminderRow({
  item,
  today,
  leadDaysDefault,
  onEdit,
  onComplete,
}: {
  item: ReminderDto;
  today: CalendarDay;
  leadDaysDefault: number;
  /** Gets the button too, so the focus can return to it. If the row moves
   *  to another group meanwhile, its data-reminder-id finds the new one. */
  onEdit: (item: ReminderDto, button: HTMLButtonElement) => void;
  onComplete: (variables: CompleteVariables) => void;
}) {
  const action = item.status.status === "needs_setup" ? "設定" : "編輯";
  const EmailIcon = item.emailEnabled ? MailIcon : MailXIcon;
  const emailText = item.emailEnabled ? "Email 通知：開" : "Email 通知：關";

  return (
    <li
      data-reminder-row={item.id}
      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4 text-card-foreground"
    >
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Takes the focus when the row before it moves away
              (useListFocus). */}
          <h3
            tabIndex={-1}
            className="min-w-0 rounded-sm font-medium wrap-anywhere outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {item.title}
          </h3>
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
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {item.lifecycle === "active" && (
          <CompleteActions
            item={item}
            leadDaysDefault={leadDaysDefault}
            onComplete={onComplete}
          />
        )}
        <Button
          variant="outline"
          data-reminder-id={item.id}
          aria-label={`${action}「${item.title}」`}
          onClick={(event) => onEdit(item, event.currentTarget)}
        >
          {action}
        </Button>
      </div>
    </li>
  );
}
