// Google sign-in for the E2E tests, done entirely in the test process.
//
// The app has no test-only sign-in: it runs exactly as in production and
// sends the browser to accounts.google.com. Playwright stops that request
// and plays Google's part: it creates the user (first sign-in only) and a
// new session straight in the E2E database with Better Auth's testUtils
// plugin, sets the signed session cookie, and sends the browser to the
// callbackURL the app asked for. Nothing here is reachable from a deployed
// site, because the code only exists in this test process.
//
// Not covered: a successful Google callback (/api/auth/callback/google) and
// the account hooks that run there. The integration tests cover those.
import type { BrowserContext, Page, Route } from "@playwright/test";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { testUtils } from "better-auth/plugins";
import { eq } from "drizzle-orm";

import { authOptions } from "../../src/lib/auth-options";

import { db, schema } from "./db";
import { E2E_AUTH_SECRET, E2E_BASE_URL } from "./env";

// The same table options and secret as the test server, so the cookie it
// signs is one the server accepts.
const testAuth = betterAuth({
  ...authOptions,
  baseURL: E2E_BASE_URL,
  secret: E2E_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  plugins: [testUtils()],
});

export type GoogleAccount = { email: string; name: string };

/** What the app sent to Google on the last sign-in. */
export type GoogleRequest = { callbackURL: string; loginHint?: string };

/**
 * Answers every Google sign-in in this page as `account`. Returns the
 * requests the app made, newest last, so a test can check, for example,
 * that account deletion asked Google for the same account.
 */
export async function fakeGoogle(
  page: Page,
  account: GoogleAccount,
): Promise<GoogleRequest[]> {
  const requests: GoogleRequest[] = [];

  // The app asks Better Auth for Google's URL and says where to come back
  // to. The real flow keeps callbackURL on the server until Google's
  // callback; the fake reads it here instead.
  await page.route("**/api/auth/sign-in/social", async (route) => {
    const body = route.request().postDataJSON() as {
      callbackURL: string;
      loginHint?: string;
    };
    requests.push({ callbackURL: body.callbackURL, loginHint: body.loginHint });
    await route.continue();
  });

  await page.route("https://accounts.google.com/**", async (route) => {
    const request = requests.at(-1);
    if (!request) throw new Error("Google was opened without a sign-in");

    await signIn(page.context(), account);
    await route.fulfill({
      status: 302,
      headers: { location: new URL(request.callbackURL, E2E_BASE_URL).href },
    });
  });

  return requests;
}

/**
 * From now on the user presses "Cancel" at Google: the browser goes to the
 * app's real callback with error=access_denied, as Google sends it. Returns
 * a function that puts the normal fake back.
 */
export async function cancelAtGoogle(page: Page): Promise<() => Promise<void>> {
  const pattern = "https://accounts.google.com/**";
  const cancel = async (route: Route) => {
    const asked = new URL(route.request().url()).searchParams;
    const callback = new URL(asked.get("redirect_uri") ?? "");
    callback.searchParams.set("error", "access_denied");
    callback.searchParams.set("state", asked.get("state") ?? "");
    await route.fulfill({
      status: 302,
      headers: { location: callback.href },
    });
  };
  // Playwright asks the route added last first.
  await page.route(pattern, cancel);
  return () => page.unroute(pattern, cancel);
}

/** A new session for `account`, creating the user on the first sign-in. */
async function signIn(context: BrowserContext, account: GoogleAccount) {
  const test = (await testAuth.$context).test;

  const [existing] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, account.email));
  const userId =
    existing?.id ??
    (await test.saveUser(test.createUser({ ...account, emailVerified: true })))
      .id;

  const { cookies } = await test.login({ userId });
  await context.addCookies(cookies);
}
