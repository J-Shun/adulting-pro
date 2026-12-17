// GET /api/line/link: starts linking LINE (UI spec 4.6, USER_FLOWS 13).
// The settings page links here; the browser goes on to LINE's consent page.
import { NextResponse } from "next/server";

import { setLinkCookie } from "@/features/line/server/link-cookie";
import { lineLoginConfig } from "@/lib/line/config";
import { authorizeUrl, createLinkRequest } from "@/lib/line/login";
import { getSessionUser } from "@/lib/session";

export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/auth", request.url));

  const config = lineLoginConfig();
  if (!config) {
    return NextResponse.redirect(
      new URL("/settings?line=unavailable", request.url),
    );
  }

  const linkRequest = createLinkRequest();
  const callback = new URL("/api/line/callback", request.url);
  const response = NextResponse.redirect(
    authorizeUrl(config, linkRequest, callback.href),
  );
  setLinkCookie(
    response,
    { ...linkRequest, userId: user.id },
    callback.protocol === "https:",
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
