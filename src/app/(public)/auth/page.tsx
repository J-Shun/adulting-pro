import type { Metadata } from "next";
import Link from "next/link";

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
      {/* One-sentence data summary only; the full text lives on /about
          (US-21-AC3). */}
      <p className="text-sm text-muted-foreground">
        我們用你的 Google 名稱與 Email 登入和寄送提醒信，不會公開。{" "}
        <Link href="/about" className="underline underline-offset-4">
          了解更多
        </Link>
      </p>
    </main>
  );
}
