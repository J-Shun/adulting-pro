// Server-side session reads: the one place pages and Route Handlers ask
// "who is signed in?". src/proxy.ts only checks that a session cookie
// exists; this file checks the session against the database.
import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { auth } from "./auth";

// Only the fields the UI needs. The raw session also carries the session
// token, IP address and user agent, which must not reach Client Components.
export type CurrentUser = {
  id: string;
  name: string;
  email: string;
};

// React's cache() shares one result per request, so several components can
// call this without querying the database again. Nothing is kept across
// requests, so a sign-out takes effect on the next request.
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const session = await auth.api.getSession({ headers: await headers() });

  // redirect() throws, so the code below only runs with a valid session.
  if (!session) {
    redirect("/auth");
  }

  const { id, name, email } = session.user;
  return { id, name, email };
});
