import {
  getRedirectUrl,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { config, proxy } from "./proxy";

const BASE = "http://localhost:3000";
// The cookie name Better Auth uses over http (local dev). Over https it
// adds a __Secure- prefix, which getSessionCookie also accepts.
const SESSION_COOKIE = "better-auth.session_token=some-token";

function doesMatch(path: string) {
  return unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: path });
}

function request(path: string, cookie?: string) {
  return new NextRequest(
    `${BASE}${path}`,
    cookie ? { headers: { cookie } } : undefined,
  );
}

describe("proxy", () => {
  it("US-01-AC1 redirects a signed-out visit to /dashboard to /auth", () => {
    expect(doesMatch("/dashboard")).toBe(true);

    const response = proxy(request("/dashboard"));

    expect(getRedirectUrl(response)).toBe(`${BASE}/auth`);
  });

  it("lets a request with a session cookie through", () => {
    const response = proxy(request("/dashboard", SESSION_COOKIE));

    expect(getRedirectUrl(response)).toBeNull();
  });

  it.each([
    "/dashboard",
    "/dashboard/anything",
    "/settings",
    "/settings/account",
  ])("runs on the signed-in-only path %s", (path) => {
    expect(doesMatch(path)).toBe(true);
  });

  it("US-01-AC7 sends someone signed in from the home page to /dashboard", () => {
    expect(doesMatch("/")).toBe(true);

    const response = proxy(request("/", SESSION_COOKIE));

    expect(getRedirectUrl(response)).toBe(`${BASE}/dashboard`);
  });

  it("shows the home page to a visitor", () => {
    const response = proxy(request("/"));

    expect(getRedirectUrl(response)).toBeNull();
  });

  it.each(["/auth", "/about", "/emergency", "/api/auth/get-session"])(
    "does not run on the public path %s",
    (path) => {
      expect(doesMatch(path)).toBe(false);
    },
  );
});
