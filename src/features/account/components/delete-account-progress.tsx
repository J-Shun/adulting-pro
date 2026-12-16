"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { ApiClientError, errorMessage } from "@/lib/api/client";
import { endSession } from "@/lib/end-session";

import { deleteAccount } from "../api";

/**
 * /settings/delete-account, where Google sends the browser back after the
 * user signed in again: deletes the account at once, then leaves for the
 * home page (user flow 8). `googleFailed`: Google sign-in did not complete,
 * so nothing is sent.
 */
export function DeleteAccountProgress({
  googleFailed,
}: {
  googleFailed: boolean;
}) {
  const queryClient = useQueryClient();
  const deletion = useMutation({
    mutationFn: deleteAccount,
    // Nothing of the user is left: drop this tab's memory with a full page
    // load (US-03-AC4).
    onSuccess: () => endSession(queryClient, "/"),
  });

  // Once per visit, even when Strict Mode runs effects twice in development.
  const sent = useRef(false);
  const { mutate } = deletion;
  useEffect(() => {
    if (googleFailed || sent.current) return;
    sent.current = true;
    mutate();
  }, [googleFailed, mutate]);

  if (googleFailed) {
    return <NotDeleted>沒有完成 Google 驗證，帳號沒有刪除。</NotDeleted>;
  }

  if (deletion.isError) {
    const { error } = deletion;
    if (error instanceof ApiClientError && error.code === "forbidden") {
      return (
        <NotDeleted>
          {error.message}
          。如果你在 Google 選了另一個帳號，請改用原本的帳號再試一次。
        </NotDeleted>
      );
    }
    return (
      <NotDeleted
        retry={
          <Button variant="outline" onClick={() => deletion.mutate()}>
            再試一次
          </Button>
        }
      >
        帳號沒有刪除：{errorMessage(error)}
      </NotDeleted>
    );
  }

  return (
    <p role="status" className="text-muted-foreground">
      正在刪除帳號…
    </p>
  );
}

function NotDeleted({
  children,
  retry,
}: {
  children: React.ReactNode;
  retry?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border p-4"
    >
      <p className="flex items-start gap-2">
        <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{children}</span>
      </p>
      <div className="flex gap-2">
        {retry}
        <Button variant="outline" asChild>
          <Link href="/settings">回設定頁</Link>
        </Button>
      </div>
    </div>
  );
}
