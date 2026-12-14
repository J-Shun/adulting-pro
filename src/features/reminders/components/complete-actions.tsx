import { CheckIcon } from "lucide-react";
import { useId } from "react";

import { Button } from "@/components/ui/button";

import type { ReminderDto } from "../types";
import {
  useIsChanging,
  type CompleteVariables,
} from "../use-complete-reminder";
import { CompleteOnDatePopover } from "./complete-on-date-popover";

/** "Complete" and "change date" for a reminder in progress (UI spec 4.2). */
export function CompleteActions({
  item,
  leadDaysDefault,
  onComplete,
}: {
  item: ReminderDto;
  leadDaysDefault: number;
  onComplete: (variables: CompleteVariables) => void;
}) {
  const changing = useIsChanging(item.id);
  const hintId = useId();

  if (!item.canComplete) {
    return (
      <div className="flex items-center gap-2">
        <Button
          disabled
          aria-label={`完成「${item.title}」`}
          aria-describedby={hintId}
        >
          <CheckIcon aria-hidden />
          完成
        </Button>
        <span id={hintId} className="text-sm text-muted-foreground">
          請先完成設定
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        aria-label={`完成「${item.title}」`}
        // Not `disabled`, which would drop the keyboard focus.
        aria-disabled={changing}
        className="aria-disabled:opacity-50"
        onClick={(event) => {
          // The second click of a double click (detail 2). The first one moved
          // this reminder away and may have put another one under the pointer,
          // which nobody meant to complete.
          if (changing || event.detail > 1) return;
          onComplete({ item });
        }}
      >
        <CheckIcon aria-hidden />
        完成
      </Button>
      <CompleteOnDatePopover
        item={item}
        leadDaysDefault={leadDaysDefault}
        disabled={changing}
        onComplete={onComplete}
      />
    </div>
  );
}
