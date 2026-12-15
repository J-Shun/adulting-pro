import {
  CalendarIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  CirclePauseIcon,
  ClockIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import type { ItemStatus } from "@/lib/date";

import { statusLabel } from "../labels";

const STYLES: Record<
  ItemStatus["status"],
  { icon: LucideIcon; className: string }
> = {
  overdue: {
    icon: TriangleAlertIcon,
    className: "bg-status-overdue-surface text-status-overdue",
  },
  due_soon: {
    icon: ClockIcon,
    className: "bg-status-due-soon-surface text-status-due-soon",
  },
  normal: {
    icon: CalendarIcon,
    className: "bg-status-normal-surface text-status-normal",
  },
  needs_setup: {
    icon: CircleHelpIcon,
    className: "border-dashed border-muted-foreground text-muted-foreground",
  },
  completed: {
    icon: CircleCheckIcon,
    className: "bg-status-completed-surface text-status-completed",
  },
  disabled: {
    icon: CirclePauseIcon,
    className: "bg-status-disabled-surface text-status-disabled",
  },
};

/** A status as color, icon and text together, never color alone. */
export function StatusBadge({ status }: { status: ItemStatus }) {
  const { icon: Icon, className } = STYLES[status.status];
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {statusLabel(status)}
    </span>
  );
}
