import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { user } from "@/db/schema";
import { startAccountDeletion } from "@/features/account/server/deletion";
import { apiRequest, errorOf } from "@/test/api/test-requests";
import {
  sessionCookieCleared,
  signInAs,
  signOut,
} from "@/test/api/test-session";
import { createTestUser } from "@/test/db/test-users";

import { DELETE } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

beforeEach(() => {
  signOut();
});

const send = () =>
  DELETE(apiRequest("/api/me", { method: "DELETE" }), undefined);

async function exists(id: string) {
  const rows = await db.select().from(user).where(eq(user.id, id));
  return rows.length > 0;
}

describe("DELETE /api/me", () => {
  it("deletes the account and expires the session cookie", async () => {
    const me = await createTestUser();
    await startAccountDeletion(me.id, new Date(Date.now() - 60_000));
    signInAs(me, { signedInAt: new Date(Date.now() - 30_000) });

    const response = await send();

    expect(response.status).toBe(204);
    expect(await exists(me.id)).toBe(false);
    expect(sessionCookieCleared()).toBe(true);
  });

  it("answers 403 without a sign-in after the confirmation", async () => {
    const me = await createTestUser();
    signInAs(me, { signedInAt: new Date(Date.now() - 60_000) });
    await startAccountDeletion(me.id);

    const response = await send();

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("forbidden");
    expect(await exists(me.id)).toBe(true);
    expect(sessionCookieCleared()).toBe(false);
  });

  it("needs a session", async () => {
    const response = await send();

    expect(response.status).toBe(401);
  });
});
