import { useId, useState, type ReactNode, type SubmitEvent } from "react";

import { FieldError, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTitle,
} from "@/components/ui/popover";
import { computeStatus, todayInTaipei, type CalendarDay } from "@/lib/date";

import { calendarDaySchema } from "../schemas";
import type { ReminderDto } from "../types";

interface EnableProps {
  item: ReminderDto;
  leadDaysDefault: number;
  pending: boolean;
  error: string | undefined;
  onEnable: (nextDueDate: CalendarDay) => void;
}

/**
 * Makes a disabled reminder, or a completed one-time one, active again. The
 * next due date has to be confirmed first (US-08-AC3, US-09-AC2).
 */
export function EnablePopover({
  open,
  onOpenChange,
  onCloseAutoFocus,
  children,
  ...props
}: EnableProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  /** The element to open next to. */
  children: ReactNode;
}) {
  const titleId = useId();
  const action = props.item.lifecycle === "completed" ? "重新開啟" : "重新啟用";

  return (
    <Popover
      open={open}
      // Closing while it is being saved would hide the outcome.
      onOpenChange={(next) => !props.pending && onOpenChange(next)}
    >
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent
        align="end"
        aria-labelledby={titleId}
        className="p-4"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <PopoverTitle id={titleId} className="wrap-anywhere">
          {action}「{props.item.title}」
        </PopoverTitle>
        {/* Mounted only while open, so it starts afresh every time. */}
        <EnableForm {...props} action={action} />
      </PopoverContent>
    </Popover>
  );
}

function EnableForm({
  item,
  leadDaysDefault,
  pending,
  error,
  onEnable,
  action,
}: EnableProps & { action: string }) {
  const completed = item.lifecycle === "completed";
  // A reopened reminder needs a new date; the old one is done with.
  const [nextDueDate, setNextDueDate] = useState(
    completed ? "" : (item.nextDueDate ?? ""),
  );
  const valid = calendarDaySchema.safeParse(nextDueDate).success;
  const overdue =
    valid &&
    computeStatus(
      { ...item, lifecycle: "active", nextDueDate },
      todayInTaipei(),
      leadDaysDefault,
    ).status === "overdue";

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid && !pending) onEnable(nextDueDate);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FormField
        label="下一次到期日"
        hint={
          completed
            ? "填寫新的到期日後，會回到進行中。"
            : "請確認日期。停用期間錯過的提醒不會補寄。"
        }
      >
        {(control) => (
          <Input
            {...control}
            type="date"
            value={nextDueDate}
            onChange={(event) => setNextDueDate(event.target.value)}
          />
        )}
      </FormField>
      <p aria-live="polite" className="empty:hidden">
        {overdue && `這個日期已經過了，${action}後會立即顯示為逾期。`}
      </p>
      {error !== undefined && (
        <div role="alert">
          <FieldError>{error}</FieldError>
        </div>
      )}
      <Button type="submit" disabled={!valid || pending}>
        {pending ? "處理中…" : `確認${action}`}
      </Button>
    </form>
  );
}
