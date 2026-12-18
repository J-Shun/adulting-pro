// LINE for the E2E tests, played entirely by the test process.
//
// The app runs exactly as in production, with LINE's two hosts pointed at
// the small HTTP server below. /api/line/link redirects to LINE's consent
// page; Playwright does not see requests that follow a redirect, so
// fakeLine() lets the app answer /api/line/link and replaces the consent
// page with what comes after it: LINE's redirect back to the callback.
// The callback's server-side calls (token, ID token verification, friend
// check) reach the HTTP server. Nothing here is reachable from a deployed
// site.
//
// The fake keeps no session: the "authorization code" carries what the
// consent page saw (LINE user id, nonce, PKCE challenge, friendship), and
// the ID token is that same text. Only friendships are remembered, so the
// profile API can answer.
import { createHash } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";

import type { Page } from "@playwright/test";

import { E2E_LINE } from "./env";

type Grant = {
  sub: string;
  nonce: string;
  codeChallenge: string;
  clientId: string;
  redirectUri: string;
};

const encode = (grant: Grant) =>
  Buffer.from(JSON.stringify(grant)).toString("base64url");
const decode = (text: string): Grant =>
  JSON.parse(Buffer.from(text, "base64url").toString("utf8")) as Grant;

/** What the user does on LINE's consent page. */
export type LineAnswer =
  { lineUserId: string; addsFriend: boolean } | { cancels: true };

/**
 * Answers LINE's consent page in this page with `answer`. Returns the
 * consent page addresses the app redirected to, newest last.
 */
export async function fakeLine(page: Page, answer: LineAnswer) {
  const visits: URL[] = [];
  await page.route("**/api/line/link", async (route) => {
    const response = await route.fetch({ maxRedirects: 0 });
    const url = new URL(response.headers().location!);
    if (url.pathname !== "/oauth2/v2.1/authorize") {
      // Not on the way to LINE (signed out, for example).
      return route.fulfill({ response });
    }
    visits.push(url);
    const back = new URL(url.searchParams.get("redirect_uri")!);
    back.searchParams.set("state", url.searchParams.get("state")!);

    if ("cancels" in answer) {
      back.searchParams.set("error", "access_denied");
      back.searchParams.set("error_description", "The user has not agreed.");
    } else {
      // bot_prompt=aggressive: adding the friend happens on LINE, before
      // the app hears of the user.
      await setFriend(answer.lineUserId, answer.addsFriend);
      back.searchParams.set(
        "code",
        encode({
          sub: answer.lineUserId,
          nonce: url.searchParams.get("nonce")!,
          codeChallenge: url.searchParams.get("code_challenge")!,
          clientId: url.searchParams.get("client_id")!,
          redirectUri: back.origin + back.pathname,
        }),
      );
    }
    // The app's own response, cookie included, with a new destination.
    await route.fulfill({
      response,
      headers: { ...response.headers(), location: back.href },
    });
  });
  return visits;
}

/** Tells the fake server whether `lineUserId` follows the Official Account. */
async function setFriend(lineUserId: string, friend: boolean) {
  const response = await fetch(`${E2E_LINE.apiUrl}/test/friends`, {
    method: "POST",
    body: JSON.stringify({ lineUserId, friend }),
  });
  if (!response.ok) throw new Error("The fake LINE server is not running");
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * LINE's API as the callback uses it. Started by e2e/global-setup.ts;
 * returns a function that stops it.
 */
export async function startFakeLineServer(): Promise<() => Promise<void>> {
  const friends = new Map<string, boolean>();

  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, E2E_LINE.apiUrl);
    const body = await readBody(request);
    const json = (status: number, data: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(data));
    };

    try {
      if (request.method === "POST" && url.pathname === "/test/friends") {
        const { lineUserId, friend } = JSON.parse(body) as {
          lineUserId: string;
          friend: boolean;
        };
        friends.set(lineUserId, friend);
        return json(200, {});
      }

      if (request.method === "POST" && url.pathname === "/oauth2/v2.1/token") {
        const form = new URLSearchParams(body);
        const grant = decode(form.get("code")!);
        const challenge = createHash("sha256")
          .update(form.get("code_verifier") ?? "")
          .digest("base64url");
        if (
          form.get("client_id") !== E2E_LINE.loginChannelId ||
          form.get("client_secret") !== E2E_LINE.loginChannelSecret ||
          form.get("redirect_uri") !== grant.redirectUri ||
          challenge !== grant.codeChallenge
        ) {
          return json(400, { error: "invalid_grant" });
        }
        return json(200, {
          access_token: "fake-line-access-token",
          id_token: form.get("code"),
          token_type: "Bearer",
        });
      }

      if (request.method === "POST" && url.pathname === "/oauth2/v2.1/verify") {
        const form = new URLSearchParams(body);
        const grant = decode(form.get("id_token")!);
        if (
          form.get("client_id") !== grant.clientId ||
          form.get("nonce") !== grant.nonce
        ) {
          return json(400, { error: "invalid_request" });
        }
        return json(200, {
          iss: "https://access.line.me",
          sub: grant.sub,
          aud: grant.clientId,
          nonce: grant.nonce,
        });
      }

      const profile = url.pathname.match(/^\/v2\/bot\/profile\/([^/]+)$/);
      if (request.method === "GET" && profile) {
        if (
          request.headers.authorization !==
          `Bearer ${E2E_LINE.messagingAccessToken}`
        ) {
          return json(401, { message: "Authentication failed" });
        }
        return friends.get(decodeURIComponent(profile[1]!))
          ? json(200, { userId: profile[1], displayName: "測試" })
          : json(404, { message: "Not found" });
      }

      json(404, { message: "Not found" });
    } catch {
      json(400, { error: "invalid_request" });
    }
  });

  await new Promise<void>((resolve) =>
    server.listen(E2E_LINE.apiPort, "127.0.0.1", resolve),
  );
  return () =>
    new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
}
