// GET /api/line/callback: where LINE sends the browser back after consent.
// Always ends on /settings?line=<result>, or /auth when signed out.
import { NextResponse } from "next/server";

import { completeLineLink } from "@/features/line/server/callback";
import {
  clearLinkCookie,
  readLinkCookie,
} from "@/features/line/server/link-cookie";
import { getSessionUser } from "@/lib/session";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const user = await getSessionUser();

  // Signed out (or the session expired) on the way: link nothing.
  const destination = user
    ? new URL(
        `/settings?line=${await completeLineLink({
          userId: user.id,
          attempt: readLinkCookie(request),
          params: url.searchParams,
          redirectUri: new URL(url.pathname, url.origin).href,
          now: new Date(),
        })}`,
        url.origin,
      )
    : new URL("/auth", url.origin);

  // Redirect with 303 so a reload does not replay the code. The attempt is
  // used up whatever the result.
  const response = NextResponse.redirect(destination, 303);
  clearLinkCookie(response);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
