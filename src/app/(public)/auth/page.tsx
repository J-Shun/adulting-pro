import type { Metadata } from "next";

import { DataUseSummary } from "@/features/auth/data-use-summary";
import { GoogleSignInButton } from "@/features/auth/google-sign-in-button";

export const metadata: Metadata = {
  title: "登入",
};

// Static page: it reads no cookies, so it prerenders whole. Signed-in
// visitors are not redirected away yet.
export default function AuthPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">
        登入超越初級大人
      </h1>
      <GoogleSignInButton />
      {/* One-sentence data summary only (US-21-AC3). */}
      <DataUseSummary />
    </main>
  );
}
