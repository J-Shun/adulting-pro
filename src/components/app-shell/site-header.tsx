import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** The header of the public pages (UI spec 3.2). */
export function SiteHeader() {
  return (
    <HeaderFrame>
      {/* Reads a cookie, so it streams in; the page around it is static. */}
      <Suspense>
        <SignInOrBack />
      </Suspense>
    </HeaderFrame>
  );
}

/**
 * The header of pages that must be the same for everyone, signed in or not:
 * the handbooks, built once as static HTML. It reads no cookie, so one link
 * serves both; a visitor following it lands on /auth.
 */
export function StaticSiteHeader() {
  return (
    <HeaderFrame>
      <Button asChild variant="outline">
        <Link href="/dashboard">我的提醒</Link>
      </Button>
    </HeaderFrame>
  );
}

/**
 * The header of the home page. Only visitors see that page (proxy sends
 * anyone with a session cookie to /dashboard), so "登入" needs no cookie
 * check and the page stays static.
 */
export function VisitorSiteHeader() {
  return (
    <HeaderFrame>
      <Button asChild variant="outline">
        <Link href="/auth">登入</Link>
      </Button>
    </HeaderFrame>
  );
}

function HeaderFrame({ children }: { children: ReactNode }) {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-4 px-4 md:px-6">
        <Link
          href="/"
          className="rounded-sm font-heading text-lg outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          超越初級大人
        </Link>
        {children}
      </div>
    </header>
  );
}

/**
 * Only looks whether there is a session cookie, without asking the database:
 * this decides on a label. With an expired one, /dashboard redirects to
 * /auth.
 */
export async function SignInOrBack() {
  const signedIn = getSessionCookie(await headers()) !== null;
  return (
    <Button asChild variant="outline">
      {signedIn ? (
        <Link href="/dashboard">回到提醒</Link>
      ) : (
        <Link href="/auth">登入</Link>
      )}
    </Button>
  );
}
