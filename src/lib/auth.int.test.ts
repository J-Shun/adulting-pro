// Google sign-in through Better Auth's real handler, against the test
// database. Only Google's token endpoint is faked (MSW): it answers the
// authorization code with tokens, as Google would. Checks that none of them
// reaches the account table (./auth-tokens.ts), and that signing in and out
// still work without them.
import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { account, session, user } from "@/db/schema";
import { mockApi } from "@/test/msw/server";
import { createTestUser } from "@/test/db/test-users";

const BASE = "http://localhost:3000";

// auth.ts reads these when it is imported.
vi.hoisted(() => {
  process.env.BETTER_AUTH_SECRET = "test-secret-for-the-integration-tests-only";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  process.env.GOOGLE_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
});

const { auth } = await import("./auth");

const google = mockApi();

type GoogleProfile = { sub: string; email: string; name: string };

function newProfile(): GoogleProfile {
  const sub = randomUUID();
  return { sub, email: `${sub}@example.test`, name: "Google User" };
}

/** An unsigned JWT: Better Auth decodes the ID token from the code exchange. */
function idTokenFor(profile: GoogleProfile): string {
  const part = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return [
    part({ alg: "RS256", typ: "JWT" }),
    part({
      iss: "https://accounts.google.com",
      aud: "test-client-id",
      email_verified: true,
      picture: "https://example.test/avatar.png",
      ...profile,
    }),
    "signature",
  ].join(".");
}

/** Cookies from Set-Cookie headers, as a Cookie request header. */
function cookieHeader(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

/**
 * Signs in with Google as `profile`: starts the sign-in, then comes back to
 * the callback with a code that the fake token endpoint accepts. Returns the
 * cookies the callback set.
 */
async function signInWithGoogle(profile: GoogleProfile): Promise<string> {
  google.use(
    http.post("https://oauth2.googleapis.com/token", () =>
      HttpResponse.json({
        access_token: "google-access-token",
        refresh_token: "google-refresh-token",
        id_token: idTokenFor(profile),
        expires_in: 3599,
        token_type: "Bearer",
        scope: "openid email profile",
      }),
    ),
  );

  const start = await auth.handler(
    new Request(`${BASE}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify({ provider: "google", callbackURL: "/dashboard" }),
    }),
  );
  expect(start.status).toBe(200);
  const { url } = (await start.json()) as { url: string };
  const state = new URL(url).searchParams.get("state");

  const callback = await auth.handler(
    new Request(
      `${BASE}/api/auth/callback/google?code=test-code&state=${state}`,
      { headers: { cookie: cookieHeader(start) } },
    ),
  );
  expect(callback.status).toBe(302);
  expect(callback.headers.get("location")).toBe("/dashboard");
  return cookieHeader(callback);
}

async function googleAccountOf(profile: GoogleProfile) {
  const [row] = await db
    .select()
    .from(account)
    .where(eq(account.accountId, profile.sub));
  if (!row) throw new Error("The sign-in created no Google account row");
  return row;
}

function expectNoTokens(row: typeof account.$inferSelect) {
  expect(row).toMatchObject({
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  });
}

describe("a Google sign-in that did not finish", () => {
  it("comes back to the sign-in page when cancelled at Google", async () => {
    const start = await auth.handler(
      new Request(`${BASE}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE },
        body: JSON.stringify({ provider: "google", callbackURL: "/dashboard" }),
      }),
    );
    const { url } = (await start.json()) as { url: string };
    const state = new URL(url).searchParams.get("state");

    const callback = await auth.handler(
      new Request(
        `${BASE}/api/auth/callback/google?error=access_denied&state=${state}`,
        { headers: { cookie: cookieHeader(start) } },
      ),
    );

    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe("/auth?error=access_denied");
  });

  it("comes back to the sign-in page when the attempt is unknown or too old", async () => {
    const callback = await auth.handler(
      new Request(
        `${BASE}/api/auth/callback/google?code=test-code&state=unknown`,
      ),
    );

    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toMatch(/^\/auth\?error=/);
  });
});

describe("Google sign-in stores no Google tokens", () => {
  it("creates a new user and account without them", async () => {
    const profile = newProfile();

    await signInWithGoogle(profile);

    const row = await googleAccountOf(profile);
    expectNoTokens(row);
    // Still known: who the account is, and what Google allowed.
    expect(row.providerId).toBe("google");
    expect(row.scope).toContain("email");
  });

  it("stores none when an existing account signs in again", async () => {
    const profile = newProfile();
    await signInWithGoogle(profile);

    await signInWithGoogle(profile);

    expectNoTokens(await googleAccountOf(profile));
  });

  it("clears tokens an account kept from before", async () => {
    const profile = newProfile();
    const existing = await createTestUser({
      email: profile.email,
      emailVerified: true,
    });
    await db.insert(account).values({
      accountId: profile.sub,
      providerId: "google",
      userId: existing.id,
      accessToken: "old-access-token",
      refreshToken: "old-refresh-token",
      idToken: "old-id-token",
      accessTokenExpiresAt: new Date(),
      updatedAt: new Date(),
    });

    await signInWithGoogle(profile);

    expectNoTokens(await googleAccountOf(profile));
  });

  it("stores none when Google is linked to an existing user", async () => {
    const profile = newProfile();
    const existing = await createTestUser({
      email: profile.email,
      emailVerified: true,
    });

    await signInWithGoogle(profile);

    const row = await googleAccountOf(profile);
    expect(row.userId).toBe(existing.id);
    expectNoTokens(row);
  });

  it("still signs in and out", async () => {
    const profile = newProfile();
    const cookies = await signInWithGoogle(profile);
    const [signedIn] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, profile.email));
    if (!signedIn) throw new Error("The sign-in created no user");

    const current = await auth.api.getSession({
      headers: new Headers({ cookie: cookies }),
    });
    expect(current?.user.email).toBe(profile.email);

    const signOut = await auth.handler(
      new Request(`${BASE}/api/auth/sign-out`, {
        method: "POST",
        headers: { cookie: cookies, origin: BASE },
      }),
    );
    expect(signOut.status).toBe(200);
    // No provider logout URL: Google has none, so the ID token is not needed.
    expect(await signOut.json()).toEqual({ success: true });
    expect(
      await db.select().from(session).where(eq(session.userId, signedIn.id)),
    ).toEqual([]);
  });
});
