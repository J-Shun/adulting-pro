// Test double for src/lib/session.ts in Route Handler tests. The real module
// asks Better Auth for the session cookie; here the test says who is signed
// in. Use it in a test file with:
//
//   vi.mock("@/lib/session", () => import("@/test/api/test-session"));
//
// and import signInAs/signOut from "@/test/api/test-session". Vitest gives
// each test file its own module instances, so the signed-in user never leaks
// between files.
import { ApiError } from "@/lib/api/http";
import type { CurrentUser } from "@/lib/session";
import { createTestUser, type TestUser } from "@/test/db/test-users";

let current: CurrentUser | null = null;
let signedInAt = new Date();
let cookieCleared = false;

/**
 * Signs in as `user`. `signedInAt` is when the session was created (by
 * default now), for the routes that need a fresh sign-in.
 */
export function signInAs(
  user: TestUser,
  options: { signedInAt?: Date } = {},
): void {
  signedInAt = options.signedInAt ?? new Date();
  cookieCleared = false;
  const { id, name, email, welcomeSeenAt } = user;
  current = {
    id,
    name,
    email,
    welcomeSeen: welcomeSeenAt !== null,
  };
}

export function signOut(): void {
  current = null;
  cookieCleared = false;
}

/** Whether the code under test expired the session cookie. */
export function sessionCookieCleared(): boolean {
  return cookieCleared;
}

/** Creates a user in the test database and signs in as them. */
export async function signInAsNewUser(
  overrides: Parameters<typeof createTestUser>[0] = {},
): Promise<TestUser> {
  const user = await createTestUser(overrides);
  signInAs(user);
  return user;
}

// The same functions, with the same results, as src/lib/session.ts.

export async function getSessionUser(): Promise<CurrentUser | null> {
  return current;
}

export async function getCurrentUser(): Promise<CurrentUser> {
  if (!current) throw new Error("getCurrentUser: nobody is signed in");
  return current;
}

export async function requireApiUser(): Promise<CurrentUser> {
  if (!current) throw new ApiError("unauthorized", "請先登入");
  return current;
}

export async function requireApiSignIn(): Promise<{
  user: CurrentUser;
  signedInAt: Date;
}> {
  return { user: await requireApiUser(), signedInAt };
}

export async function clearSessionCookie(): Promise<void> {
  cookieCleared = true;
}
