// The LINE callback against the test database, with LINE played by MSW.
import { eq } from "drizzle-orm";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { lineLinks } from "@/db/schema";
import {
  LINK_COOKIE,
  type LinkAttempt,
} from "@/features/line/server/link-cookie";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { lineLinkOf, randomLineUserId } from "@/test/db/test-line-links";
import { createTestUser } from "@/test/db/test-users";
import { mockApi } from "@/test/msw/server";

import { GET } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

const api = mockApi();
const CHANNEL_ID = "1234567890";
const ORIGIN = "http://localhost:3000";

/** A fake LINE: the code "code-for:<id>" belongs to LINE user <id>. */
function fakeLine({ friend = true }: { friend?: boolean } = {}) {
  const seen = { token: 0, profile: 0 };
  api.use(
    http.post("https://api.line.me/oauth2/v2.1/token", async ({ request }) => {
      seen.token += 1;
      const form = new URLSearchParams(await request.text());
      if (form.get("redirect_uri") !== `${ORIGIN}/api/line/callback`) {
        return HttpResponse.json({ error: "invalid_grant" }, { status: 400 });
      }
      const sub = form.get("code")!.replace("code-for:", "");
      return HttpResponse.json({
        access_token: "line-access-token",
        id_token: `id-token-for:${sub}`,
      });
    }),
    http.post("https://api.line.me/oauth2/v2.1/verify", async ({ request }) => {
      const form = new URLSearchParams(await request.text());
      return HttpResponse.json({
        sub: form.get("id_token")!.replace("id-token-for:", ""),
        aud: CHANNEL_ID,
        // What LINE put in the token: the nonce of the attempt it was
        // issued for, the one in the cookie.
        nonce: issuedNonce,
      });
    }),
    http.get("https://api.line.me/v2/bot/profile/:userId", () => {
      seen.profile += 1;
      return friend
        ? HttpResponse.json({ displayName: "王小明" })
        : HttpResponse.json({ message: "Not found" }, { status: 404 });
    }),
  );
  return seen;
}

let issuedNonce = "nonce-1";

beforeEach(() => {
  signOut();
  issuedNonce = "nonce-1";
  vi.stubEnv("LINE_API_BASE_URL", "");
  vi.stubEnv("LINE_LOGIN_CHANNEL_ID", CHANNEL_ID);
  vi.stubEnv("LINE_LOGIN_CHANNEL_SECRET", "login-secret");
  vi.stubEnv("LINE_MESSAGING_ACCESS_TOKEN", "messaging-token");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const attemptOf = (
  userId: string,
  overrides: Partial<LinkAttempt> = {},
): LinkAttempt => ({
  state: "state-1",
  nonce: "nonce-1",
  codeVerifier: "verifier-1",
  userId,
  ...overrides,
});

function callback(
  params: Record<string, string>,
  attempt: LinkAttempt | null,
): Promise<Response> {
  const url = new URL("/api/line/callback", ORIGIN);
  url.search = new URLSearchParams(params).toString();
  const cookie = attempt
    ? `other=1; ${LINK_COOKIE}=${Buffer.from(JSON.stringify(attempt)).toString("base64url")}`
    : "other=1";
  return GET(new Request(url, { headers: { cookie } }));
}

function resultOf(response: Response): string | null {
  expect(response.status).toBe(303);
  // The attempt is used up, whatever happened.
  expect(response.headers.get("set-cookie")).toMatch(
    new RegExp(`^${LINK_COOKIE}=;.*Max-Age=0`),
  );
  return new URL(response.headers.get("location")!).searchParams.get("line");
}

async function linkOf(userId: string) {
  const [row] = await db
    .select()
    .from(lineLinks)
    .where(eq(lineLinks.userId, userId));
  return row;
}

describe("US-26 link LINE", () => {
  it("US-26-AC1 links after consent and stores only the LINE user id, link time and friend state", async () => {
    const me = await signInAsNewUser();
    const lineUserId = randomLineUserId();
    fakeLine();
    const before = Date.now();

    const response = await callback(
      { code: `code-for:${lineUserId}`, state: "state-1" },
      attemptOf(me.id),
    );

    expect(resultOf(response)).toBe("linked");
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/settings?line=linked`,
    );
    const row = await linkOf(me.id);
    expect(Object.keys(row!).sort()).toEqual(
      ["friendStatusAt", "isFriend", "lineUserId", "linkedAt", "userId"].sort(),
    );
    expect(row).toMatchObject({ lineUserId, isFriend: true });
    expect(row!.linkedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(row!.friendStatusAt).toEqual(row!.linkedAt);
  });

  describe("US-26-AC2 links nothing when signed out or when state or nonce do not match", () => {
    it("signed out: goes to sign-in, asks LINE nothing", async () => {
      const someone = await createTestUser();
      const seen = fakeLine();

      const response = await callback(
        { code: "code-for:U1", state: "state-1" },
        attemptOf(someone.id),
      );

      expect(response.headers.get("location")).toBe(`${ORIGIN}/auth`);
      expect(seen.token).toBe(0);
      expect(await linkOf(someone.id)).toBeUndefined();
    });

    it("another state: possibly forged, asks LINE nothing", async () => {
      const me = await signInAsNewUser();
      const seen = fakeLine();

      const response = await callback(
        { code: "code-for:U1", state: "forged" },
        attemptOf(me.id),
      );

      expect(resultOf(response)).toBe("failed");
      expect(seen.token).toBe(0);
      expect(await linkOf(me.id)).toBeUndefined();
    });

    it("another nonce in the ID token: replayed, not linked", async () => {
      const me = await signInAsNewUser();
      fakeLine();
      issuedNonce = "nonce-of-another-attempt";
      vi.spyOn(console, "error").mockImplementation(() => {});

      const response = await callback(
        { code: `code-for:${randomLineUserId()}`, state: "state-1" },
        attemptOf(me.id),
      );

      expect(resultOf(response)).toBe("failed");
      expect(await linkOf(me.id)).toBeUndefined();
      expect(console.error).toHaveBeenCalledWith(
        "LINE verify failed: 200 (claims mismatch)",
      );
    });
  });

  it("US-26-AC3 refuses a LINE account already linked to another user", async () => {
    const other = await createTestUser();
    const taken = await lineLinkOf(other);
    const me = await signInAsNewUser();
    fakeLine();

    const response = await callback(
      { code: `code-for:${taken.lineUserId}`, state: "state-1" },
      attemptOf(me.id),
    );

    expect(resultOf(response)).toBe("taken");
    expect(await linkOf(me.id)).toBeUndefined();
    expect(await linkOf(other.id)).toEqual(taken);
  });

  it("records a LINE account that has not added the Official Account as not a friend", async () => {
    const me = await signInAsNewUser();
    fakeLine({ friend: false });

    const response = await callback(
      { code: `code-for:${randomLineUserId()}`, state: "state-1" },
      attemptOf(me.id),
    );

    expect(resultOf(response)).toBe("linked");
    expect(await linkOf(me.id)).toMatchObject({ isFriend: false });
  });

  it("replaces the user's earlier LINE account when linking another", async () => {
    const me = await signInAsNewUser();
    await lineLinkOf(me, { isFriend: false });
    const lineUserId = randomLineUserId();
    fakeLine();

    await callback(
      { code: `code-for:${lineUserId}`, state: "state-1" },
      attemptOf(me.id),
    );

    expect(await linkOf(me.id)).toMatchObject({ lineUserId, isFriend: true });
  });

  it.each([
    [
      "cancelled on LINE's consent page",
      { error: "access_denied", state: "state-1" },
      "cancelled",
    ],
    [
      "any other LINE error",
      { error: "server_error", state: "state-1" },
      "failed",
    ],
    ["no code", { state: "state-1" }, "failed"],
  ])("does not link when %s", async (_, params, result) => {
    const me = await signInAsNewUser();
    const seen = fakeLine();

    expect(resultOf(await callback(params, attemptOf(me.id)))).toBe(result);
    expect(seen.token).toBe(0);
    expect(await linkOf(me.id)).toBeUndefined();
  });

  it("does not link without the attempt cookie: expired or another browser", async () => {
    const me = await signInAsNewUser();
    fakeLine();

    const response = await callback(
      { code: "code-for:U1", state: "state-1" },
      null,
    );

    expect(resultOf(response)).toBe("expired");
    expect(await linkOf(me.id)).toBeUndefined();
  });

  it("treats a malformed cookie as missing", async () => {
    const me = await signInAsNewUser();
    const response = await GET(
      new Request(`${ORIGIN}/api/line/callback?code=c&state=state-1`, {
        headers: { cookie: `${LINK_COOKIE}=not-json` },
      }),
    );

    expect(resultOf(response)).toBe("expired");
    expect(await linkOf(me.id)).toBeUndefined();
  });

  it("refuses an attempt started by another user in the same browser", async () => {
    const someoneElse = await createTestUser();
    const me = await signInAsNewUser();
    const seen = fakeLine();

    const response = await callback(
      { code: "code-for:U1", state: "state-1" },
      attemptOf(someoneElse.id),
    );

    expect(resultOf(response)).toBe("failed");
    expect(seen.token).toBe(0);
    expect(await linkOf(me.id)).toBeUndefined();
  });

  it("is unavailable when LINE is not configured", async () => {
    const me = await signInAsNewUser();
    vi.stubEnv("LINE_MESSAGING_ACCESS_TOKEN", "");

    const response = await callback(
      { code: "code-for:U1", state: "state-1" },
      attemptOf(me.id),
    );

    expect(resultOf(response)).toBe("unavailable");
  });

  it("does not link when LINE fails, logging no token", async () => {
    const me = await signInAsNewUser();
    api.use(
      http.post("https://api.line.me/oauth2/v2.1/token", () =>
        HttpResponse.json({ error: "invalid_grant" }, { status: 400 }),
      ),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await callback(
      { code: "code-for:U1", state: "state-1" },
      attemptOf(me.id),
    );

    expect(resultOf(response)).toBe("failed");
    expect(log).toHaveBeenCalledWith("LINE token failed: 400 (invalid_grant)");
  });

  it("lets an unexpected error through", async () => {
    const me = await signInAsNewUser();
    fakeLine();
    vi.spyOn(db, "insert").mockImplementation(() => {
      throw new Error("database down");
    });

    await expect(
      callback(
        { code: `code-for:${randomLineUserId()}`, state: "state-1" },
        attemptOf(me.id),
      ),
    ).rejects.toThrow("database down");
  });
});
