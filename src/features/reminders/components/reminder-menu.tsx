import { EllipsisIcon } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTransientOpen } from "@/hooks/use-transient-open";
import { errorMessage } from "@/lib/api/client";

import type { ReminderDto } from "../types";
import { useIsChanging } from "../use-complete-reminder";
import { useReminderLifecycle } from "../use-reminder-lifecycle";
import { DeleteDialog } from "./delete-dialog";
import { EnablePopover } from "./enable-popover";

/**
 * The "⋯" menu of a reminder, with what is needed less often: disabling,
 * re-enabling or reopening, and deleting (UI spec 4.2).
 */
export function ReminderMenu({
  item,
  leadDaysDefault,
  onChange,
}: {
  item: ReminderDto;
  leadDaysDefault: number;
  /** Just before the change, or the undoing of it, shows in the list. */
  onChange: (id: string, action: "change" | "undo") => void;
}) {
  const [menuOpen, setMenuOpen] = useTransientOpen();
  const [enableOpen, setEnableOpen] = useTransientOpen();
  const [deleteOpen, setDeleteOpen] = useTransientOpen();
  // What to open once the menu is gone. Opening it at once would have the
  // closing menu take the focus away again.
  const [next, setNext] = useState<"enable" | "delete" | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const changing = useIsChanging(item.id);
  const { disable, enable, remove } = useReminderLifecycle({ onChange });

  function openNext() {
    setNext(null);
    if (next === "enable") {
      enable.reset(); // The error of an earlier attempt.
      setEnableOpen(true);
    } else {
      remove.reset();
      setDeleteOpen(true);
    }
  }

  const returnFocus = (event: Event) => {
    event.preventDefault();
    buttonRef.current?.focus();
  };

  return (
    <>
      <EnablePopover
        open={enableOpen}
        onOpenChange={setEnableOpen}
        onCloseAutoFocus={returnFocus}
        item={item}
        leadDaysDefault={leadDaysDefault}
        pending={enable.isPending}
        error={enable.error ? errorMessage(enable.error) : undefined}
        onEnable={(nextDueDate) => enable.mutate({ item, nextDueDate })}
      >
        {/* The panel above is placed next to this. */}
        <div className="shrink-0">
          <DropdownMenu
            modal={false}
            open={menuOpen}
            onOpenChange={(open) => setMenuOpen(open && !changing)}
          >
            <DropdownMenuTrigger asChild>
              <Button
                ref={buttonRef}
                variant="ghost"
                size="icon"
                aria-label={`更多操作「${item.title}」`}
                // Not `disabled`, which would drop the keyboard focus.
                aria-disabled={changing}
                className="aria-disabled:opacity-50"
              >
                <EllipsisIcon aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-auto"
              onCloseAutoFocus={(event) => {
                if (next === null) return; // Back to the button.
                event.preventDefault();
                openNext();
              }}
            >
              {item.lifecycle === "active" ? (
                <DropdownMenuItem
                  className="px-2 py-1.5"
                  onSelect={() => disable.mutate({ item })}
                >
                  停用
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  className="px-2 py-1.5"
                  onSelect={() => setNext("enable")}
                >
                  {item.lifecycle === "completed" ? "重新開啟" : "重新啟用"}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                className="px-2 py-1.5"
                onSelect={() => setNext("delete")}
              >
                刪除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </EnablePopover>
      <DeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onCloseAutoFocus={returnFocus}
        item={item}
        pending={remove.isPending}
        error={remove.error ? errorMessage(remove.error) : undefined}
        onDelete={() => remove.mutate({ item })}
      />
    </>
  );
}
