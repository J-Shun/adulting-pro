import type { Metadata } from "next";
import { Suspense } from "react";

import { DataUseSummary } from "@/features/auth/data-use-summary";
import { GoogleSignInButton } from "@/features/auth/google-sign-in-button";

import { UnfinishedSignIn } from "./unfinished-sign-in";

export const metadata: Metadata = {
  title: "登入",
};

// Where people land who need to sign in first: an expired session, or a
// link in the LINE digest. It reads no cookies, so all but the notice about
// an unfinished sign-in is prerendered. Signed-in visitors are not
// redirected away yet.
export default function AuthPage({ searchParams }: PageProps<"/auth">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-3xl">登入超越初級大人</h1>
      <Suspense>
        <UnfinishedSignIn searchParams={searchParams} />
      </Suspense>
      <GoogleSignInButton />
      {/* One-sentence data summary only (US-21-AC3). */}
      <DataUseSummary />
    </main>
  );
}
