"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);

    // Deletes the session row and clears the session cookie.
    const { error } = await authClient.signOut();
    if (error) {
      setPending(false);
      return;
    }

    // TODO: queryClient.clear() once TanStack Query is added, so no personal
    // data stays in browser memory after sign-out.
    router.push("/");
    // Drops the client router cache, so pressing Back does not show the
    // signed-in dashboard from memory.
    router.refresh();
  }

  return (
    <Button variant="outline" onClick={handleClick} disabled={pending}>
      {pending ? "登出中…" : "登出"}
    </Button>
  );
}
