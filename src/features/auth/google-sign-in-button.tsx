"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function GoogleSignInButton() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleClick() {
    setPending(true);
    setFailed(false);

    // On success Better Auth sends the browser to Google, and Google sends
    // it back to callbackURL. Only a failure returns here.
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/dashboard",
    });

    if (error) {
      setPending(false);
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" onClick={handleClick} disabled={pending}>
        {pending ? "正在前往 Google…" : "使用 Google 登入"}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          無法連線到 Google 登入，請稍後再試。
        </p>
      )}
    </div>
  );
}
