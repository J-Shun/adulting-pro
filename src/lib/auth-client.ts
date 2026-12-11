// Better Auth client for Client Components: sign in, sign out.
// No baseURL: the auth API is served by this same app (/api/auth), so the
// client calls the current origin.
//
// Server code must not import this file; it reads the session through
// src/lib/session.ts instead.
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();
