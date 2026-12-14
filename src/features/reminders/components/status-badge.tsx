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

function statusText(status: ItemStatus): string {
  switch (status.status) {
    case "overdue":
      return `逾期 ${status.daysOverdue} 天`;
    case "due_soon":
      return status.daysLeft === 0 ? "今天到期" : `${status.daysLeft} 天後到期`;
    case "normal":
      return "正常";
    case "needs_setup":
      return "尚未設定・不會寄送提醒";
    case "completed":
      return "已完成";
    case "disabled":
      return "已停用";
  }
}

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
      {statusText(status)}
    </span>
  );
}
