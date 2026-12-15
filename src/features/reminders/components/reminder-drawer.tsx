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

import type { ReminderValues } from "../schemas";
import type { ReminderDto } from "../types";
import { useSaveReminder } from "../use-save-reminder";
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
  prefill = null,
  leadDaysDefault,
  categories,
  onClose,
  onSaved,
  onReturnFocus,
}: {
  open: boolean;
  /** Changes every time the drawer is opened, to start with a fresh form. */
  session: number;
  /** The reminder to edit, or null for a new one. */
  item: ReminderDto | null;
  /** For a new one: values to start with, such as a template's. */
  prefill?: ReminderValues | null;
  leadDaysDefault: number;
  categories: string[];
  onClose: () => void;
  onSaved: (saved: ReminderDto) => void;
  /** Called once the drawer is gone, to put the focus back on the page. */
  onReturnFocus: () => void;
}) {
  const wide = useMediaQuery("(min-width: 48rem)");
  const save = useSaveReminder();

  // Closing while it is being saved would hide the outcome, so wait for it.
  const close = () => {
    if (!save.isPending) onClose();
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
            {item === null && prefill !== null
              ? "已帶入模板內容，按儲存才會建立。"
              : "只有名稱是必填，其他可以之後再補。"}
          </SheetDescription>
        </SheetHeader>
        <ReminderForm
          key={session}
          item={item}
          prefill={prefill}
          leadDaysDefault={leadDaysDefault}
          categories={categories}
          onSave={async (values) => {
            onSaved(await save.mutateAsync({ item, values }));
          }}
          onCancel={close}
        />
      </SheetContent>
    </Sheet>
  );
}
