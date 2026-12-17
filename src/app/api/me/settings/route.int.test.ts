import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { user } from "@/db/schema";
import type { SettingsResponse } from "@/features/account/types";
import { apiRequest, bodyOf, errorOf } from "@/test/api/test-requests";
import { signInAsNewUser, signOut } from "@/test/api/test-session";
import { digestOf } from "@/test/db/test-digests";
import { createTestUser } from "@/test/db/test-users";

import { GET, PATCH } from "./route";

vi.mock("@/lib/session", () => import("@/test/api/test-session"));

beforeEach(() => {
  signOut();
});

const get = () => GET(apiRequest("/api/me/settings"), undefined);
const patch = (body: unknown) =>
  PATCH(apiRequest("/api/me/settings", { method: "PATCH", body }), undefined);

async function settingsFrom(response: Response): Promise<SettingsResponse> {
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return bodyOf<SettingsResponse>(response);
}

async function storedSettings(id: string) {
  const [row] = await db
    .select({ digestPaused: user.digestPaused })
    .from(user)
    .where(eq(user.id, id));
  return row;
}

describe("GET /api/me/settings", () => {
  it("returns the Google email, email not paused and no digest for a new user", async () => {
    const me = await signInAsNewUser({ name: "王小明" });

    expect(await settingsFrom(await get())).toEqual({
      name: "王小明",
      email: me.email,
      digestPaused: false,
      lastDigest: null,
    });
  });

  it("returns the latest digest by day, whatever its status", async () => {
    const me = await signInAsNewUser();
    await digestOf(me, { digestDate: "2026-12-14", status: "failed" });
    await digestOf(me, { digestDate: "2026-12-15", status: "skipped" });
    await digestOf(me, { digestDate: "2026-12-10", status: "accepted" });

    const { lastDigest } = await settingsFrom(await get());

    expect(lastDigest).toEqual({ date: "2026-12-15", status: "skipped" });
  });

  it("looks only at the signed-in user's own digests and never returns the provider's error", async () => {
    const someoneElse = await createTestUser();
    await digestOf(someoneElse, {
      digestDate: "2026-12-15",
      status: "accepted",
    });
    const me = await signInAsNewUser();
    await digestOf(me, {
      digestDate: "2026-12-01",
      status: "failed",
      lastError: "domain example.com is not verified",
    });

    const response = await get();

    const text = await response.text();
    expect(JSON.parse(text).lastDigest).toEqual({
      date: "2026-12-01",
      status: "failed",
    });
    expect(text).not.toContain("not verified");
  });

  it("needs a session", async () => {
    const response = await get();

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
  });
});

describe("PATCH /api/me/settings", () => {
  it("US-17-AC1 pauses the daily digest for the signed-in user only", async () => {
    const me = await signInAsNewUser();
    const someoneElse = await createTestUser();

    const settings = await settingsFrom(await patch({ digestPaused: true }));

    expect(settings.digestPaused).toBe(true);
    expect(await storedSettings(me.id)).toEqual({ digestPaused: true });
    expect((await storedSettings(someoneElse.id))?.digestPaused).toBe(false);
  });

  it("resumes email", async () => {
    const me = await signInAsNewUser({ digestPaused: true });

    const settings = await settingsFrom(await patch({ digestPaused: false }));

    expect(settings.digestPaused).toBe(false);
    expect((await storedSettings(me.id))?.digestPaused).toBe(false);
  });

  it.each([
    // There is no global default lead days: each reminder has its own.
    ["default lead days", { leadDaysDefault: 30 }],
    [
      "default lead days beside the pause",
      { leadDaysDefault: 30, digestPaused: true },
    ],
    ["a pause flag that is not a boolean", { digestPaused: "yes" }],
    ["an unknown field", { email: "someone@example.com" }],
    ["an empty body", {}],
  ])("refuses %s and changes nothing", async (_, body) => {
    const me = await signInAsNewUser();

    const response = await patch(body);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(await storedSettings(me.id)).toEqual({ digestPaused: false });
  });

  it("refuses a body that is not JSON", async () => {
    await signInAsNewUser();

    const response = await patch("{");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("invalid_json");
  });

  it("needs a session", async () => {
    const response = await patch({ digestPaused: true });

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
  });
});
