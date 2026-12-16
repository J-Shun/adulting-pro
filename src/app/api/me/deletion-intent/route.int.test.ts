import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { verification } from "@/db/schema";
import { REAUTH_WINDOW_MS } from "@/features/account/server/deletion";
import { apiRequest, errorOf } from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";

import { POST } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

beforeEach(() => {
  signOut();
});

const send = () =>
  POST(apiRequest("/api/me/deletion-intent", { method: "POST" }), undefined);

describe("POST /api/me/deletion-intent", () => {
  it("opens 5 minutes for the deletion", async () => {
    const me = await signInAsNewUser();

    const before = Date.now();
    const response = await send();

    expect(response.status).toBe(204);
    const [intent] = await db
      .select()
      .from(verification)
      .where(eq(verification.identifier, `account-deletion:${me.id}`));
    expect(intent?.value).toBe(me.id);
    expect(intent!.expiresAt.getTime() - intent!.createdAt.getTime()).toBe(
      REAUTH_WINDOW_MS,
    );
    expect(intent!.createdAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it("needs a session", async () => {
    const response = await send();

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
  });
});
