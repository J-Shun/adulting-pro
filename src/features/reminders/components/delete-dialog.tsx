import { FieldError } from "@/components/form-field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useTransientOpen } from "@/hooks/use-transient-open";

import type { ReminderDto } from "../types";

/** The delete button, which asks before it deletes (UI spec 4.2). */
export function DeleteDialog({
  item,
  disabled,
  pending,
  error,
  onDelete,
}: {
  item: ReminderDto;
  disabled: boolean;
  pending: boolean;
  error: string | undefined;
  onDelete: () => void;
}) {
  const [open, setOpen] = useTransientOpen();

  return (
    <AlertDialog
      open={open}
      // Closing while it is being deleted would hide the outcome.
      onOpenChange={(next) => !pending && setOpen(next)}
    >
      <AlertDialogTrigger asChild>
        <Button variant="destructive" disabled={disabled}>
          刪除
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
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
