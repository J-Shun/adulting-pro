import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { lineLinks } from "@/db/schema";
import { apiRequest, errorOf } from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { lineLinkOf } from "@/test/db/test-line-links";
import { createTestUser } from "@/test/db/test-users";

import { DELETE } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

beforeEach(() => {
  signOut();
});

const unlink = () =>
  DELETE(apiRequest("/api/me/line", { method: "DELETE" }), undefined);

const linkOf = async (userId: string) =>
  (await db.select().from(lineLinks).where(eq(lineLinks.userId, userId)))[0];

describe("DELETE /api/me/line", () => {
  it("removes only the signed-in user's link", async () => {
    const someoneElse = await createTestUser();
    const theirs = await lineLinkOf(someoneElse);
    const me = await signInAsNewUser();
    await lineLinkOf(me);

    const response = await unlink();

    expect(response.status).toBe(204);
    expect(await linkOf(me.id)).toBeUndefined();
    expect(await linkOf(someoneElse.id)).toEqual(theirs);
  });

  it("is a no-op when nothing is linked", async () => {
    await signInAsNewUser();

    expect((await unlink()).status).toBe(204);
  });

  it("needs a session", async () => {
    const response = await unlink();

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
  });
});
