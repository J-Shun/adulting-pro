"use client";

import { cn } from "cn";
import { useEffect, useRef } from "react";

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

/** Where "逐項設定" is: the item on screen is `position` of `total`. */
export interface WalkthroughStep {
  position: number;
  total: number;
  onSkip: () => void;
}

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
  walkthrough = null,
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
  /** Set while going through the items to set up, one after another. */
  walkthrough?: WalkthroughStep | null;
  leadDaysDefault: number;
  categories: string[];
  onClose: () => void;
  onSaved: (saved: ReminderDto) => void;
  /** Called once the drawer is gone, to put the focus back on the page. */
  onReturnFocus: () => void;
}) {
  const wide = useMediaQuery("(min-width: 48rem)");
  const save = useSaveReminder();
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Closing while it is being saved would hide the outcome, so wait for it.
  const close = () => {
    if (!save.isPending) onClose();
  };

  // A new form while the drawer stays open (the next item to set up): the
  // field that had the focus is gone, so start again from the title, which
  // says where the user is.
  const shownRef = useRef<number | null>(null);
  useEffect(() => {
    if (!open) {
      shownRef.current = null;
      return;
    }
    if (shownRef.current !== null && shownRef.current !== session) {
      titleRef.current?.focus();
    }
    shownRef.current = session;
  }, [open, session]);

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
          <SheetTitle ref={titleRef} tabIndex={-1} className="outline-none">
            {item === null ? "新增提醒" : "編輯提醒"}
            {walkthrough && (
              <span className="ms-2 text-sm font-normal text-muted-foreground">
                逐項設定 {walkthrough.position}/{walkthrough.total}
              </span>
            )}
          </SheetTitle>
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
          {...(walkthrough && {
            cancelLabel: "結束設定",
            onSkip: walkthrough.onSkip,
          })}
        />
      </SheetContent>
    </Sheet>
  );
}
