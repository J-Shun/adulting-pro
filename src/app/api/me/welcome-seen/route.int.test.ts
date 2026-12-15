import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { user } from "@/db/schema";
import { apiRequest, errorOf } from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { createTestUser } from "@/test/db/test-users";

import { POST } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

beforeEach(() => {
  signOut();
});

const send = () =>
  POST(apiRequest("/api/me/welcome-seen", { method: "POST" }), undefined);

async function welcomeSeenAt(id: string) {
  const [row] = await db
    .select({ welcomeSeenAt: user.welcomeSeenAt })
    .from(user)
    .where(eq(user.id, id));
  return row?.welcomeSeenAt;
}

describe("POST /api/me/welcome-seen", () => {
  it("records when the welcome dialog was first shown", async () => {
    const me = await signInAsNewUser();
    const someoneElse = await createTestUser();

    const before = Date.now();
    const response = await send();

    expect(response.status).toBe(204);
    const seenAt = await welcomeSeenAt(me.id);
    expect(seenAt?.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(await welcomeSeenAt(someoneElse.id)).toBeNull();
  });

  it("keeps the first time when it is sent again", async () => {
    const firstTime = new Date("2026-12-01T00:00:00Z");
    const me = await signInAsNewUser({ welcomeSeenAt: firstTime });

    expect((await send()).status).toBe(204);

    expect(await welcomeSeenAt(me.id)).toEqual(firstTime);
  });

  it("needs a session", async () => {
    const response = await send();

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
  });
});
