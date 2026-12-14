import { useId, useState, type SubmitEvent } from "react";

import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTransientOpen } from "@/hooks/use-transient-open";
import { todayInTaipei } from "@/lib/date";
import { formatFullDate } from "@/lib/date-format";

import { calendarDaySchema, completeReminderSchemaFor } from "../schemas";
import {
  canReplaceNextDue,
  completeItem,
  nextDueProblem,
} from "../transitions";
import type { ReminderDto } from "../types";
import type { CompleteVariables } from "../use-complete-reminder";
import { StatusBadge } from "./status-badge";

interface CompleteOnDateProps {
  item: ReminderDto;
  leadDaysDefault: number;
  onComplete: (variables: CompleteVariables) => void;
}

/** "Change date": complete on a past day, with a preview (UI spec 4.2). */
export function CompleteOnDatePopover({
  disabled,
  ...props
}: CompleteOnDateProps & { disabled: boolean }) {
  const [open, setOpen] = useTransientOpen();
  const titleId = useId();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label={`改日期完成「${props.item.title}」`}
          aria-disabled={disabled}
          className="aria-disabled:opacity-50"
          onClick={(event) => disabled && event.preventDefault()}
        >
          改日期
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-labelledby={titleId} className="p-4">
        <PopoverTitle id={titleId} className="wrap-anywhere">
          完成「{props.item.title}」
        </PopoverTitle>
        {/* Mounted only while open, so it starts afresh every time. */}
        <CompleteOnDateForm
          {...props}
          onComplete={(variables) => {
            setOpen(false);
            props.onComplete(variables);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function CompleteOnDateForm({
  item,
  leadDaysDefault,
  onComplete,
}: CompleteOnDateProps) {
  const today = todayInTaipei();
  const [completedOn, setCompletedOn] = useState(today);
  // Null until the user changes the computed date.
  const [ownNextDue, setOwnNextDue] = useState<string | null>(null);

  const dateError = completeReminderSchemaFor(today).safeParse({ completedOn })
    .error?.issues[0]?.message;
  const computed = dateError
    ? null
    : completeItem(item, { completedOn }, today, leadDaysDefault);
  const replaceable =
    computed !== null && canReplaceNextDue(item, computed, today);

  const nextDue = ownNextDue ?? computed?.nextDueDate ?? "";
  let nextDueError: string | undefined;
  if (replaceable && ownNextDue !== null) {
    nextDueError =
      calendarDaySchema.safeParse(ownNextDue).error?.issues[0]?.message ??
      nextDueProblem(item, computed, ownNextDue, today) ??
      undefined;
  }
  const nextDueDate =
    replaceable && ownNextDue !== null && ownNextDue !== computed.nextDueDate
      ? ownNextDue
      : undefined;
  const valid = computed !== null && nextDueError === undefined;
  const result = valid
    ? completeItem(item, { completedOn, nextDueDate }, today, leadDaysDefault)
    : null;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid) onComplete({ item, completedOn, nextDueDate });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FormField label="完成日期" error={dateError}>
        {(control) => (
          <Input
            {...control}
            type="date"
            max={today}
            value={completedOn}
            onChange={(event) => setCompletedOn(event.target.value)}
          />
        )}
      </FormField>
      {replaceable && (
        <FormField
          label="下一次到期日"
          hint="下一期也已經過期，可以直接改成之後的日期。"
          error={nextDueError}
        >
          {(control) => (
            <Input
              {...control}
              type="date"
              value={nextDue}
              onChange={(event) => setOwnNextDue(event.target.value)}
            />
          )}
        </FormField>
      )}
      <div
        aria-live="polite"
        className="flex flex-wrap items-center gap-2 empty:hidden"
      >
        {result !== null && <Preview result={result} />}
      </div>
      <Button type="submit" disabled={!valid}>
        確認完成
      </Button>
    </form>
  );
}

function Preview({ result }: { result: ReminderDto }) {
  if (result.lifecycle === "completed" || result.nextDueDate === null) {
    return <p>完成後狀態會變為「已完成」，不再提醒。</p>;
  }
  return (
    <>
      <p>下一次到期日：{formatFullDate(result.nextDueDate)}</p>
      {result.status.status === "overdue" && (
        <StatusBadge status={result.status} />
      )}
    </>
  );
}
