"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { endSession } from "@/lib/end-session";

export function SignOutButton() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);

    // Deletes the session row and clears the session cookie.
    const { error } = await authClient.signOut();
    if (error) {
      setPending(false);
      return;
    }

    endSession(queryClient, "/");
  }

  return (
    <Button variant="outline" onClick={handleClick} disabled={pending}>
      {pending ? "登出中…" : "登出"}
    </Button>
  );
}
