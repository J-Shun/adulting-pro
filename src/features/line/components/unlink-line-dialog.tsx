"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { FieldError } from "@/components/form-field";
import { useToast } from "@/components/toaster";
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
import { settingsQuery } from "@/features/account/api";
import { useTransientOpen } from "@/hooks/use-transient-open";
import { errorMessage } from "@/lib/api/client";

import { unlinkLine } from "../api";

/**
 * "解除連結" and its confirmation (UI spec 4.6, user flow 13). On success the
 * dialog closes and a toast says so; a failure stays in the dialog.
 */
export function UnlinkLineDialog() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useTransientOpen();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    setPending(true);
    setError(undefined);
    try {
      await unlinkLine();
    } catch (failure) {
      setError(errorMessage(failure));
      return;
    } finally {
      setPending(false);
    }
    const previous = queryClient.getQueryData(settingsQuery.queryKey);
    if (previous) {
      queryClient.setQueryData(settingsQuery.queryKey, {
        ...previous,
        line: { status: "unlinked" },
      });
    }
    void queryClient.invalidateQueries({ queryKey: settingsQuery.queryKey });
    setOpen(false);
    toast({ type: "success", title: "已解除 LINE 連結" });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) setError(undefined);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="outline">解除連結</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>要解除 LINE 連結嗎？</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-2">
              <p>解除後不會再推送每日摘要到這個 LINE。</p>
              <p>已收到的訊息會留在 LINE 聊天紀錄裡，本站無法刪除。</p>
              <p>你仍是官方帳號的好友，可以自行在 LINE 封鎖或刪除。</p>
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
            {pending ? "解除中…" : "解除連結"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
