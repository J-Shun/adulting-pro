import { CheckIcon } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type RefObject,
  type SubmitEvent,
} from "react";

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
import {
  useIsChanging,
  type CompleteVariables,
} from "../use-complete-reminder";
import { StatusBadge } from "./status-badge";

interface CompleteProps {
  item: ReminderDto;
  leadDaysDefault: number;
  onComplete: (variables: CompleteVariables) => void;
}

/**
 * The "complete" button of a reminder in progress. It opens a panel with the
 * completion date, today unless changed, and a preview (UI spec 4.2).
 */
export function CompletePopover(props: CompleteProps) {
  const { item } = props;
  const [open, setOpen] = useTransientOpen();
  const changing = useIsChanging(item.id);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const hintId = useId();

  if (!item.canComplete) {
    return (
      <div className="flex items-center gap-2">
        <span id={hintId} className="text-sm text-muted-foreground">
          請先完成設定
        </span>
        <Button
          disabled
          aria-label={`完成「${item.title}」`}
          aria-describedby={hintId}
        >
          <CheckIcon aria-hidden />
          完成
        </Button>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          aria-label={`完成「${item.title}」`}
          // Not `disabled`, which would drop the keyboard focus.
          aria-disabled={changing}
          className="aria-disabled:opacity-50"
          onClick={(event) => {
            // The second click of a double click (detail 2) would close the
            // panel again, or open the one of a reminder that moved up.
            if (changing || event.detail > 1) event.preventDefault();
          }}
        >
          <CheckIcon aria-hidden />
          完成
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-labelledby={titleId}
        className="p-4"
        onOpenAutoFocus={(event) => {
          // Not the date: it is usually right, and then Enter is enough.
          event.preventDefault();
          confirmRef.current?.focus();
        }}
      >
        <PopoverTitle id={titleId} className="wrap-anywhere">
          完成「{item.title}」
        </PopoverTitle>
        {/* Mounted only while open, so it starts afresh every time. */}
        <CompleteForm
          {...props}
          confirmRef={confirmRef}
          onComplete={(variables) => {
            setOpen(false);
            props.onComplete(variables);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function CompleteForm({
  item,
  leadDaysDefault,
  onComplete,
  confirmRef,
}: CompleteProps & { confirmRef: RefObject<HTMLButtonElement | null> }) {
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
      <Button
        ref={confirmRef}
        type="submit"
        disabled={!valid}
        onKeyDown={(event) => {
          // Holding Enter on "complete" opens the panel and keeps going; only
          // a second press confirms.
          if (event.repeat) event.preventDefault();
        }}
      >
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
