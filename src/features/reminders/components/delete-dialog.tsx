import { FieldError } from "@/components/form-field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import type { ReminderDto } from "../types";

/** Asks before it deletes (UI spec 4.2). */
export function DeleteDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  item,
  pending,
  error,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  item: ReminderDto;
  pending: boolean;
  error: string | undefined;
  onDelete: () => void;
}) {
  return (
    <AlertDialog
      open={open}
      // Closing while it is being deleted would hide the outcome.
      onOpenChange={(next) => !pending && onOpenChange(next)}
    >
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            要刪除「{item.title}」嗎？
          </AlertDialogTitle>
          <AlertDialogDescription>
            完成歷史會一併刪除，而且無法復原。
            {item.lifecycle === "active" &&
              "如果只是暫時不需要，可以改用停用。"}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error !== undefined && (
          <div role="alert">
            <FieldError>{error}</FieldError>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
          {/* Not an AlertDialogAction: that closes before the server has
              answered. */}
          <Button variant="destructive" disabled={pending} onClick={onDelete}>
            {pending ? "刪除中…" : "確定刪除"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
