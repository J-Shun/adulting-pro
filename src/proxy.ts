// Optimistic sign-in check for the signed-in-only pages: it only looks for
// the Better Auth session cookie and never queries the database, because
// proxy runs before every matched request, prefetches included.
// A forged or expired cookie passes here; getCurrentUser()
// (src/lib/session.ts) is the real check and redirects to /auth itself.
import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/auth", request.url));
  }
  return NextResponse.next();
}

// Proxy runs only on these paths. `:path*` matches zero or more segments,
// so "/dashboard" and "/dashboard/anything" both match.
// Public pages (/, /auth, /about, /emergency) and /api are left out.
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/reminders/:path*",
    "/vault/:path*",
    "/settings/:path*",
  ],
};
