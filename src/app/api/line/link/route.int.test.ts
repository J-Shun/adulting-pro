import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { signInAsNewUser, signOut } from "@/test/api/test-session";

import { GET } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

beforeEach(() => {
  signOut();
  vi.stubEnv("LINE_AUTH_BASE_URL", "");
  vi.stubEnv("LINE_LOGIN_CHANNEL_ID", "1234567890");
  vi.stubEnv("LINE_LOGIN_CHANNEL_SECRET", "login-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const link = (origin = "http://localhost:3000") =>
  GET(new Request(`${origin}/api/line/link`));

describe("GET /api/line/link", () => {
  it("sends a signed-in user to LINE with a callback on this site and keeps the attempt in a cookie", async () => {
    const me = await signInAsNewUser();

    const response = await link();

    expect(response.status).toBe(307);
    const to = new URL(response.headers.get("location")!);
    expect(to.origin + to.pathname).toBe(
      "https://access.line.me/oauth2/v2.1/authorize",
    );
    expect(to.searchParams.get("redirect_uri")).toBe(
      "http://localhost:3000/api/line/callback",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");

    const cookie = response.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^line_link=/);
    expect(cookie).toContain("Path=/api/line/callback");
    expect(cookie).toContain("Max-Age=600");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).not.toContain("Secure");
    const value = cookie.split(";")[0]!.slice("line_link=".length);
    const attempt = JSON.parse(Buffer.from(value, "base64url").toString());
    expect(attempt).toMatchObject({
      userId: me.id,
      state: to.searchParams.get("state"),
      nonce: to.searchParams.get("nonce"),
    });
  });

  it("marks the cookie Secure over https", async () => {
    await signInAsNewUser();

    const response = await link("https://adulting.example.test");

    expect(response.headers.get("set-cookie")).toContain("Secure");
  });

  it("sends a signed-out visitor to sign in, without a cookie", async () => {
    const response = await link();

    expect(response.headers.get("location")).toBe("http://localhost:3000/auth");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("returns to settings when LINE Login is not configured", async () => {
    await signInAsNewUser();
    vi.stubEnv("LINE_LOGIN_CHANNEL_SECRET", "");

    const response = await link();

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/settings?line=unavailable",
    );
  });
});
