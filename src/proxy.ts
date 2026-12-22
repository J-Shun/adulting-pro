// Optimistic sign-in check: it only looks for the Better Auth session
// cookie and never queries the database, because proxy runs before every
// matched request, prefetches included.
// A forged or expired cookie passes here; getCurrentUser()
// (src/lib/session.ts) is the real check and redirects to /auth itself.
import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const signedIn = getSessionCookie(request) !== null;

  // The home page is for visitors: someone signed in goes straight to their
  // reminders (US-01-AC7). Doing it here keeps the page itself static.
  // With an expired cookie, /dashboard then sends them on to /auth.
  if (request.nextUrl.pathname === "/") {
    return signedIn
      ? NextResponse.redirect(new URL("/dashboard", request.url))
      : NextResponse.next();
  }

  if (!signedIn) {
    return NextResponse.redirect(new URL("/auth", request.url));
  }
  return NextResponse.next();
}

// Proxy runs only on these paths. `:path*` matches zero or more segments,
// so "/dashboard" and "/dashboard/anything" both match; "/" matches only
// the home page. The other public pages (/auth, /about, /emergency) and
// /api are left out.
export const config = {
  matcher: ["/", "/dashboard/:path*", "/settings/:path*"],
};
