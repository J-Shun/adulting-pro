"use client";

import { cn } from "cn";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";

import type { ReminderDto } from "../types";
import {
  useIsChanging,
  type CompleteVariables,
  type UndoVariables,
} from "../use-complete-reminder";
import { useSaveReminder } from "../use-save-reminder";
import { ReminderDrawerActions } from "./reminder-drawer-actions";
import { ReminderForm } from "./reminder-form";

/**
 * The reminder form in a panel: from the right on wide screens, from the
 * bottom on phones. Only the side changes, so rotating a phone keeps what
 * was typed.
 */
export function ReminderDrawer({
  open,
  session,
  item,
  leadDaysDefault,
  categories,
  onClose,
  onSaved,
  onComplete,
  onUndo,
  onLifecycleChange,
  onReturnFocus,
}: {
  open: boolean;
  /** Changes every time the drawer is opened, to start with a fresh form. */
  session: number;
  /** The reminder to edit, or null for a new one. */
  item: ReminderDto | null;
  leadDaysDefault: number;
  categories: string[];
  onClose: () => void;
  onSaved: (saved: ReminderDto) => void;
  /** Both close the drawer: it would keep the focus away from the toast. */
  onComplete: (variables: CompleteVariables) => void;
  onUndo: (variables: UndoVariables) => void;
  /** Just before disabling, enabling or deleting shows in the list. */
  onLifecycleChange: (id: string) => void;
  /** Called once the drawer is gone, to put the focus back on the page. */
  onReturnFocus: () => void;
}) {
  const wide = useMediaQuery("(min-width: 48rem)");
  const save = useSaveReminder();
  const changing = useIsChanging(item?.id ?? "");

  // Closing in the middle of a change would hide the outcome, so wait for it.
  const close = () => {
    if (!save.isPending && !changing) onClose();
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        className={cn(
          "gap-0",
          wide
            ? "data-[side=right]:w-full data-[side=right]:sm:max-w-md"
            : "max-h-[90dvh] rounded-t-xl",
        )}
        onCloseAutoFocus={(event) => {
          // Radix returns focus to its own trigger button, and this drawer
          // has none: any row can open it.
          event.preventDefault();
          onReturnFocus();
        }}
      >
        <SheetHeader>
          <SheetTitle>{item === null ? "新增提醒" : "編輯提醒"}</SheetTitle>
          <SheetDescription>
            只有名稱是必填，其他可以之後再補。
          </SheetDescription>
        </SheetHeader>
        <ReminderForm
          key={session}
          item={item}
          leadDaysDefault={leadDaysDefault}
          categories={categories}
          onSave={async (values) => {
            onSaved(await save.mutateAsync({ item, values }));
          }}
          onCancel={close}
        >
          {({ unsaved, saving }) =>
            item !== null && (
              <ReminderDrawerActions
                item={item}
                leadDaysDefault={leadDaysDefault}
                unsaved={unsaved}
                saving={saving}
                onComplete={onComplete}
                onUndo={onUndo}
                onChange={onLifecycleChange}
                onDone={onClose}
              />
            )
          }
        </ReminderForm>
      </SheetContent>
    </Sheet>
  );
}
