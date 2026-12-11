// Serves every Better Auth endpoint under /api/auth/* (Google sign-in
// redirect, OAuth callback, get-session, sign-out). Better Auth's own
// endpoints only use GET and POST.
import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler(auth);
