import { ChevronRightIcon, BellIcon, BellOffIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { CalendarDay } from "@/lib/date";
import { distanceText } from "@/lib/date-format";

import { scheduleSummary } from "../labels";
import type { ReminderDto } from "../types";
import type { CompleteVariables } from "../use-complete-reminder";
import { CompletePopover } from "./complete-popover";
import { DueSticker } from "./due-sticker";
import { ReminderMenu } from "./reminder-menu";
import { StatusBadge } from "./status-badge";

/** One reminder in the list (UI spec 4.1). Renders an <li>. */
export function ReminderRow({
  item,
  today,
  onView,
  onEdit,
  onComplete,
  onLifecycleChange,
}: {
  item: ReminderDto;
  today: CalendarDay;
  /** Both get the button too, so the focus can return to it. If the row
   *  moves to another group meanwhile, its data-reminder-id finds the new
   *  edit button. */
  onView: (item: ReminderDto, button: HTMLButtonElement) => void;
  onEdit: (item: ReminderDto, button: HTMLButtonElement) => void;
  onComplete: (variables: CompleteVariables) => void;
  /** Just before disabling, enabling or deleting shows in the list. */
  onLifecycleChange: (id: string, action: "change" | "undo") => void;
}) {
  const action = item.status.status === "needs_setup" ? "設定" : "編輯";
  const DigestIcon = item.digestEnabled ? BellIcon : BellOffIcon;
  const digestText = item.digestEnabled
    ? "列入每日摘要：開"
    : "列入每日摘要：關";
  const digestIcon = (
    <span title={digestText}>
      <DigestIcon aria-hidden className="size-4" />
      <span className="sr-only">{digestText}</span>
    </span>
  );

  return (
    <li
      data-reminder-row={item.id}
      className="flex rounded-xl border bg-card text-card-foreground"
    >
      <DueSticker date={item.nextDueDate} status={item.status} today={today} />
      {/* The dashed left border is the sticker's tear line. */}
      <div className="flex min-w-0 flex-1 flex-col gap-2 border-l-2 border-dashed p-4 md:pl-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {/* Takes the focus when the row before it moves away
              (useListFocus). The button inside does not: pressing Enter once
              too often would open the panel. */}
            <h3
              tabIndex={-1}
              className="min-w-0 rounded-sm text-[1.0625rem] font-semibold wrap-anywhere outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <button
                type="button"
                aria-haspopup="dialog"
                className="cursor-pointer rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
                onClick={(event) => onView(item, event.currentTarget)}
              >
                {item.title}
                <ChevronRightIcon
                  aria-hidden
                  className="ml-0.5 inline size-4 align-[-0.15em] text-muted-foreground"
                />
              </button>
            </h3>
            <StatusBadge status={item.status} />
          </div>
          <ReminderMenu item={item} onChange={onLifecycleChange} />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {/* The date is on the sticker. How far away it is: the badge says
              it for overdue and due-soon items, so only a normal one adds
              it here (UI spec 1.2). */}
            {item.status.status === "normal" && (
              <span className="text-foreground">
                {distanceText(item.status)}
              </span>
            )}
            {item.category === null ? (
              <WithDigestIcon icon={digestIcon}>
                {scheduleSummary(item)}
              </WithDigestIcon>
            ) : (
              <>
                <span>{scheduleSummary(item)}</span>
                <WithDigestIcon icon={digestIcon}>
                  <span className="wrap-anywhere">{item.category}</span>
                </WithDigestIcon>
              </>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {item.lifecycle === "active" && (
              <CompletePopover item={item} onComplete={onComplete} />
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
        </div>
      </div>
    </li>
  );
}

/**
 * The last item of the details line with the digest icon after it, kept
 * together: on a narrow screen the icon wraps with its neighbour instead of
 * ending up alone on a line.
 */
function WithDigestIcon({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-x-4">
      {children}
      {icon}
    </span>
  );
}
