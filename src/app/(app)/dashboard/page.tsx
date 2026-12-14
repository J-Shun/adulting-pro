import type { Metadata } from "next";
import { Suspense } from "react";

import { SignOutButton } from "@/features/auth/sign-out-button";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "儀表板",
};

// The page shell is static and prerenders. Only <Greeting> reads the
// session, so it streams in behind the Suspense boundary on each request.
export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">儀表板</h1>
      <Suspense fallback={<p className="text-muted-foreground">載入中…</p>}>
        <Greeting />
      </Suspense>
    </main>
  );
}

async function Greeting() {
  // Redirects to /auth when there is no valid session.
  const user = await getCurrentUser();

  return (
    <div className="flex items-center justify-between gap-4">
      <p>嗨，{user.name}</p>
      <SignOutButton />
    </div>
  );
}
