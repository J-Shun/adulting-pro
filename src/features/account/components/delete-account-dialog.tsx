"use client";

import { useState } from "react";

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
import { errorMessage } from "@/lib/api/client";
import { authClient } from "@/lib/auth-client";

import { startAccountDeletion } from "../api";

/** Where Google sends the browser back to; that page deletes the account. */
export const DELETE_ACCOUNT_PATH = "/settings/delete-account";

/**
 * "刪除帳號" and its dialog (UI spec 4.6, user flow 8). Confirming opens 5
 * minutes on the server, then leaves for Google to sign in again.
 */
export function DeleteAccountDialog({ email }: { email: string }) {
  const [open, setOpen] = useTransientOpen();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    setPending(true);
    setError(undefined);
    try {
      await startAccountDeletion();
    } catch (failure) {
      setPending(false);
      setError(errorMessage(failure));
      return;
    }

    // On success the browser leaves for Google; only a failure returns.
    // The hint preselects the account being deleted in Google's picker.
    const { error: signInError } = await authClient.signIn.social({
      provider: "google",
      loginHint: email,
      callbackURL: DELETE_ACCOUNT_PATH,
      errorCallbackURL: `${DELETE_ACCOUNT_PATH}?google=failed`,
    });
    if (signInError) {
      setPending(false);
      setError("無法連線到 Google 登入，請稍後再試。");
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Closing while on the way to Google would hide the outcome.
        if (pending) return;
        setOpen(next);
        if (!next) setError(undefined);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="destructive">刪除帳號</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>要刪除帳號嗎？</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-2">
              <p>
                會刪除你的帳號、所有提醒、完成紀錄、每日摘要與寄送紀錄、LINE
                連結，以及登入資料，而且無法復原。
              </p>
              <p>
                已送到 LINE
                的每日摘要會留在你的聊天紀錄裡，本站無法收回；你也仍是官方帳號的好友，可以自行在
                LINE 封鎖或刪除。
              </p>
              <p>
                按「確認刪除」後，請在 5 分鐘內重新以 Google
                登入同一個帳號，完成後就會刪除。
              </p>
            </div>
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
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => void confirm()}
          >
            {pending ? "正在前往 Google…" : "確認刪除"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
