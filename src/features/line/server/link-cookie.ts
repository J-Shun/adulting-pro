// The cookie that carries a link attempt from /api/line/link to
// /api/line/callback: state, nonce, PKCE verifier and who started it.
// httpOnly (no script reads it), sent only to the callback, and gone after
// 10 minutes or the first callback, whichever comes first.
import "server-only";

import type { NextResponse } from "next/server";
import { z } from "zod";

import type { LinkRequest } from "@/lib/line/login";

export const LINK_COOKIE = "line_link";
export const LINK_COOKIE_PATH = "/api/line/callback";
const LINK_COOKIE_MAX_AGE = 10 * 60;

export interface LinkAttempt extends LinkRequest {
  /** The signed-in user who started it; the callback must be the same. */
  userId: string;
}

const attemptSchema = z.object({
  state: z.string().min(1),
  nonce: z.string().min(1),
  codeVerifier: z.string().min(1),
  userId: z.string().min(1),
});

export function setLinkCookie(
  response: NextResponse,
  attempt: LinkAttempt,
  secure: boolean,
): void {
  response.cookies.set(LINK_COOKIE, encode(attempt), {
    httpOnly: true,
    // Lax: sent on LINE's top-level redirect back to the callback.
    sameSite: "lax",
    secure,
    path: LINK_COOKIE_PATH,
    maxAge: LINK_COOKIE_MAX_AGE,
  });
}

export function clearLinkCookie(response: NextResponse): void {
  response.cookies.set(LINK_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: LINK_COOKIE_PATH,
    maxAge: 0,
  });
}

/** The attempt in the request's cookie, or null if absent or not ours. */
export function readLinkCookie(request: Request): LinkAttempt | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== LINK_COOKIE) continue;
    return decode(rest.join("="));
  }
  return null;
}

function encode(attempt: LinkAttempt): string {
  return Buffer.from(JSON.stringify(attempt)).toString("base64url");
}

function decode(value: string): LinkAttempt | null {
  try {
    const json: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    );
    const parsed = attemptSchema.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
