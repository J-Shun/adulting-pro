import { CircleHelpIcon } from "lucide-react";
import { cn } from "cn";

import type { CalendarDay, ItemStatus } from "@/lib/date";
import { formatShortDate, shortDateParts } from "@/lib/date-format";

// The same colors as the status badge. The sticker only repeats them: the
// badge next to the title still says the status in color, icon and text.
const TONES: Record<ItemStatus["status"], string> = {
  overdue: "bg-status-overdue-surface text-status-overdue",
  due_soon: "bg-status-due-soon-surface text-status-due-soon",
  normal: "bg-status-normal-surface text-status-normal",
  needs_setup: "bg-muted text-muted-foreground",
  completed: "bg-status-completed-surface text-status-completed",
  disabled: "bg-status-disabled-surface text-status-disabled",
};

/**
 * The left edge of a reminder card (UI spec 1.2): the due date, large, on
 * a tag tinted by status, like the "next service" sticker on a scooter or a
 * water filter. Two notches mark the tear line to the rest of the card.
 */
export function DueSticker({
  date,
  status,
  today,
}: {
  date: CalendarDay | null;
  status: ItemStatus;
  today: CalendarDay;
}) {
  return (
    <div
      data-slot="due-sticker"
      className={cn(
        "relative flex w-21 shrink-0 flex-col items-center justify-center gap-1 rounded-l-[calc(var(--radius-xl)-1px)] px-1 py-3 text-center font-heading md:w-28",
        // The notches: circles of the page color, centered on the card border
        // where the tear line (the body's dashed left border) meets it.
        "before:absolute before:-top-[9px] before:-right-[9px] before:z-10 before:size-4 before:rounded-full before:bg-background",
        "after:absolute after:-right-[9px] after:-bottom-[9px] after:z-10 after:size-4 after:rounded-full after:bg-background",
        TONES[status.status],
      )}
    >
      {date === null ? (
        <>
          <CircleHelpIcon aria-hidden className="size-6" />
          <span className="text-xs">沒有日期</span>
        </>
      ) : (
        <StickerDate date={date} today={today} />
      )}
    </div>
  );
}

function StickerDate({
  date,
  today,
}: {
  date: CalendarDay;
  today: CalendarDay;
}) {
  const { year, monthDay, weekday } = shortDateParts(date, today);
  return (
    <time dateTime={date} className="flex flex-col items-center gap-0.5">
      {/* Read as one date, "2027/2/8（一）", not as three numbers. */}
      <span className="sr-only">{formatShortDate(date, today)}</span>
      {year !== null && (
        <span aria-hidden className="text-xs">
          {year}
        </span>
      )}
      <span
        aria-hidden
        className="text-2xl leading-none tabular-nums md:text-[1.75rem]"
      >
        {monthDay}
      </span>
      <span aria-hidden className="text-xs md:text-sm">
        {weekday}
      </span>
    </time>
  );
}
