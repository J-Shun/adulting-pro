// LINE Login against MSW: no request reaches LINE.
import { createHash } from "node:crypto";

import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockApi } from "@/test/msw/server";

import { LineApiError } from "./errors";
import {
  authorizeUrl,
  codeChallengeOf,
  createLinkRequest,
  exchangeCode,
  verifyIdToken,
} from "./login";

const api = mockApi();

const config = { channelId: "1234567890", channelSecret: "login-secret" };
const REDIRECT = "http://localhost:3000/api/line/callback";
const TOKEN_URL = "https://api.line.me/oauth2/v2.1/token";
const VERIFY_URL = "https://api.line.me/oauth2/v2.1/verify";

beforeEach(() => {
  vi.stubEnv("LINE_AUTH_BASE_URL", "");
  vi.stubEnv("LINE_API_BASE_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createLinkRequest", () => {
  it("makes new, URL-safe values for each attempt", () => {
    const first = createLinkRequest();
    const second = createLinkRequest();

    for (const value of Object.values(first)) {
      expect(value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
    expect(second.state).not.toBe(first.state);
    expect(second.nonce).not.toBe(first.nonce);
    expect(second.codeVerifier).not.toBe(first.codeVerifier);
  });
});

describe("authorizeUrl", () => {
  it("asks for openid only, offers the friend prompt and uses PKCE S256", () => {
    const request = createLinkRequest();
    const url = new URL(authorizeUrl(config, request, REDIRECT));

    expect(url.origin + url.pathname).toBe(
      "https://access.line.me/oauth2/v2.1/authorize",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: config.channelId,
      redirect_uri: REDIRECT,
      state: request.state,
      scope: "openid",
      nonce: request.nonce,
      bot_prompt: "aggressive",
      code_challenge: createHash("sha256")
        .update(request.codeVerifier)
        .digest("base64url"),
      code_challenge_method: "S256",
    });
  });

  it("matches the PKCE example of RFC 7636", () => {
    expect(codeChallengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });
});

describe("exchangeCode", () => {
  it("posts the code with the verifier and returns the ID token", async () => {
    let sent: URLSearchParams | undefined;
    api.use(
      http.post(TOKEN_URL, async ({ request }) => {
        sent = new URLSearchParams(await request.text());
        return HttpResponse.json({
          access_token: "access",
          id_token: "id-token",
        });
      }),
    );

    await expect(
      exchangeCode(config, {
        code: "the-code",
        codeVerifier: "verifier",
        redirectUri: REDIRECT,
      }),
    ).resolves.toBe("id-token");
    expect(Object.fromEntries(sent!)).toEqual({
      grant_type: "authorization_code",
      code: "the-code",
      redirect_uri: REDIRECT,
      client_id: config.channelId,
      client_secret: config.channelSecret,
      code_verifier: "verifier",
    });
  });

  it("fails with LINE's error code, or without an ID token", async () => {
    const input = { code: "c", codeVerifier: "v", redirectUri: REDIRECT };
    api.use(
      http.post(TOKEN_URL, () =>
        HttpResponse.json({ error: "invalid_grant" }, { status: 400 }),
      ),
    );
    await expect(exchangeCode(config, input)).rejects.toMatchObject({
      endpoint: "token",
      status: 400,
      detail: "invalid_grant",
    });

    api.use(
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: "a" })),
    );
    await expect(exchangeCode(config, input)).rejects.toMatchObject({
      detail: "no id_token",
    });
  });

  it("reports a network failure as status 0", async () => {
    api.use(http.post(TOKEN_URL, () => HttpResponse.error()));

    const error = await exchangeCode(config, {
      code: "c",
      codeVerifier: "v",
      redirectUri: REDIRECT,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(LineApiError);
    expect(error).toMatchObject({ status: 0 });
    expect(String(error)).toContain("network error");
  });
});

describe("verifyIdToken", () => {
  const claims = (overrides: Record<string, unknown> = {}) => ({
    iss: "https://access.line.me",
    sub: "U0123456789abcdef0123456789abcdef",
    aud: config.channelId,
    nonce: "the-nonce",
    ...overrides,
  });

  it("returns the subject after LINE checks the token with our client id and nonce", async () => {
    let sent: URLSearchParams | undefined;
    api.use(
      http.post(VERIFY_URL, async ({ request }) => {
        sent = new URLSearchParams(await request.text());
        return HttpResponse.json(claims());
      }),
    );

    await expect(
      verifyIdToken(config, { idToken: "id-token", nonce: "the-nonce" }),
    ).resolves.toBe("U0123456789abcdef0123456789abcdef");
    expect(Object.fromEntries(sent!)).toEqual({
      id_token: "id-token",
      client_id: config.channelId,
      nonce: "the-nonce",
    });
  });

  it.each([
    ["another channel", { aud: "999" }, "claims mismatch"],
    ["another nonce", { nonce: "other" }, "claims mismatch"],
    ["no subject", { sub: "" }, "no sub"],
  ])("refuses a token for %s", async (_, overrides, detail) => {
    api.use(http.post(VERIFY_URL, () => HttpResponse.json(claims(overrides))));

    await expect(
      verifyIdToken(config, { idToken: "t", nonce: "the-nonce" }),
    ).rejects.toMatchObject({ endpoint: "verify", detail });
  });

  it("fails when LINE rejects the token, even without an error body", async () => {
    api.use(
      http.post(VERIFY_URL, () =>
        HttpResponse.json({ error: "invalid_request" }, { status: 400 }),
      ),
    );
    await expect(
      verifyIdToken(config, { idToken: "t", nonce: "n" }),
    ).rejects.toMatchObject({ status: 400, detail: "invalid_request" });

    api.use(
      http.post(VERIFY_URL, () => new HttpResponse("oops", { status: 500 })),
    );
    await expect(
      verifyIdToken(config, { idToken: "t", nonce: "n" }),
    ).rejects.toMatchObject({ status: 500, detail: undefined });
  });
});
