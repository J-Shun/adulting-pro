// LINE Login, used only to learn which LINE account to send the digest to
// (PRD 7.1). It is not a sign-in method and goes through no Better Auth
// provider. scope=openid only: no name, picture or email is requested.
//
// The flow is OpenID Connect with PKCE: /api/line/link calls
// createLinkRequest() and authorizeUrl(), /api/line/callback calls
// exchangeCode() and verifyIdToken(). The tokens live only in the
// callback's memory and are dropped once the LINE user id is known.
import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { lineHosts, type LineLoginConfig } from "./config";
import { errorDetail, LineApiError, lineFetch } from "./errors";

/** The one-time values of a link attempt, kept in a cookie until LINE returns. */
export interface LinkRequest {
  /** Ties LINE's redirect to this browser (CSRF). */
  state: string;
  /** Ties the ID token to this attempt (replay). */
  nonce: string;
  /** PKCE: proves the code is exchanged by whoever started the attempt. */
  codeVerifier: string;
}

/** 32 random bytes as base64url: 43 characters, valid for all three. */
function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

export function createLinkRequest(): LinkRequest {
  return {
    state: randomToken(),
    nonce: randomToken(),
    codeVerifier: randomToken(),
  };
}

/** PKCE S256: base64url(SHA-256(verifier)). */
export function codeChallengeOf(codeVerifier: string): string {
  return createHash("sha256").update(codeVerifier).digest("base64url");
}

/**
 * LINE's consent page. bot_prompt=aggressive shows "add the Official
 * Account as a friend" right after consent (PRD 7.1).
 */
export function authorizeUrl(
  config: Pick<LineLoginConfig, "channelId">,
  request: LinkRequest,
  redirectUri: string,
): string {
  const url = new URL("/oauth2/v2.1/authorize", lineHosts().auth);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.channelId,
    redirect_uri: redirectUri,
    state: request.state,
    scope: "openid",
    nonce: request.nonce,
    bot_prompt: "aggressive",
    code_challenge: codeChallengeOf(request.codeVerifier),
    code_challenge_method: "S256",
  }).toString();
  return url.href;
}

/** Trades the authorization code for an ID token; the access token is ignored. */
export async function exchangeCode(
  config: LineLoginConfig,
  input: { code: string; codeVerifier: string; redirectUri: string },
): Promise<string> {
  const response = await lineFetch(
    "token",
    new URL("/oauth2/v2.1/token", lineHosts().api).href,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: input.code,
        redirect_uri: input.redirectUri,
        client_id: config.channelId,
        client_secret: config.channelSecret,
        code_verifier: input.codeVerifier,
      }),
    },
  );
  if (!response.ok) {
    throw new LineApiError(
      "token",
      response.status,
      await errorDetail(response),
    );
  }
  const body = (await response.json()) as { id_token?: unknown };
  if (typeof body.id_token !== "string") {
    throw new LineApiError("token", response.status, "no id_token");
  }
  return body.id_token;
}

/**
 * Has LINE verify the ID token (signature, expiry, audience and nonce) and
 * returns its subject, the LINE user id. Audience and nonce are checked
 * here again, so a wrong answer can never link the wrong account.
 */
export async function verifyIdToken(
  config: Pick<LineLoginConfig, "channelId">,
  input: { idToken: string; nonce: string },
): Promise<string> {
  const response = await lineFetch(
    "verify",
    new URL("/oauth2/v2.1/verify", lineHosts().api).href,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        id_token: input.idToken,
        client_id: config.channelId,
        nonce: input.nonce,
      }),
    },
  );
  if (!response.ok) {
    throw new LineApiError(
      "verify",
      response.status,
      await errorDetail(response),
    );
  }
  const claims = (await response.json()) as Record<string, unknown>;
  if (claims.aud !== config.channelId || claims.nonce !== input.nonce) {
    throw new LineApiError("verify", response.status, "claims mismatch");
  }
  if (typeof claims.sub !== "string" || claims.sub === "") {
    throw new LineApiError("verify", response.status, "no sub");
  }
  return claims.sub;
}
