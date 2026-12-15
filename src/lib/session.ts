// Server-side session reads: the one place pages and Route Handlers ask
// "who is signed in?". src/proxy.ts only checks that a session cookie
// exists; this file checks the session against the database.
import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { ApiError } from "./api/http";
import { auth } from "./auth";

// Only the fields the UI needs. The raw session also carries the session
// token, IP address and user agent, which must not reach Client Components.
export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  // N for items without their own lead days (computeStatus).
  leadDaysDefault: number;
  // Whether the welcome dialog has been shown (PRD 6.0). Not the time: the
  // UI only needs to know whether to show it.
  welcomeSeen: boolean;
};

// React's cache() shares one result per request, so several components can
// call this without querying the database again. Nothing is kept across
// requests, so a sign-out takes effect on the next request.
export const getSessionUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const { id, name, email, leadDaysDefault, welcomeSeenAt } = session.user;
  return {
    id,
    name,
    email,
    leadDaysDefault,
    welcomeSeen: welcomeSeenAt != null,
  };
});

/** For pages: the signed-in user, or a redirect to the sign-in page. */
export async function getCurrentUser(): Promise<CurrentUser> {
  const user = await getSessionUser();
  // redirect() throws, so the code below only runs with a valid session.
  if (!user) redirect("/auth");
  return user;
}

/**
 * For Route Handlers: the signed-in user, or a 401. An API answers with a
 * status code instead of redirecting, so the client can react to it.
 */
export async function requireApiUser(): Promise<CurrentUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError("unauthorized", "請先登入");
  return user;
}
