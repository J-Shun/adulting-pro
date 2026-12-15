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
    .select({
      leadDaysDefault: user.leadDaysDefault,
      emailPaused: user.emailPaused,
    })
    .from(user)
    .where(eq(user.id, id));
  return row;
}

describe("GET /api/me/settings", () => {
  it("returns the Google email, the defaults and no digest for a new user", async () => {
    const me = await signInAsNewUser({ name: "王小明" });

    expect(await settingsFrom(await get())).toEqual({
      name: "王小明",
      email: me.email,
      leadDaysDefault: 7,
      emailPaused: false,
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
  it("US-17-AC1 pauses all email for the signed-in user only", async () => {
    const me = await signInAsNewUser();
    const someoneElse = await createTestUser();

    const settings = await settingsFrom(await patch({ emailPaused: true }));

    expect(settings.emailPaused).toBe(true);
    expect(await storedSettings(me.id)).toEqual({
      leadDaysDefault: 7,
      emailPaused: true,
    });
    expect((await storedSettings(someoneElse.id))?.emailPaused).toBe(false);
  });

  it("changes the default lead days and resumes email in one request", async () => {
    const me = await signInAsNewUser({ emailPaused: true });

    const settings = await settingsFrom(
      await patch({ leadDaysDefault: 30, emailPaused: false }),
    );

    expect(settings).toMatchObject({ leadDaysDefault: 30, emailPaused: false });
    expect(await storedSettings(me.id)).toEqual({
      leadDaysDefault: 30,
      emailPaused: false,
    });
  });

  it("accepts the same-day option as the default", async () => {
    await signInAsNewUser();

    const settings = await settingsFrom(await patch({ leadDaysDefault: 0 }));

    expect(settings.leadDaysDefault).toBe(0);
  });

  it.each([
    ["a lead-day count that is not an option", { leadDaysDefault: 5 }],
    ["a lead-day count as text", { leadDaysDefault: "7" }],
    ["a pause flag that is not a boolean", { emailPaused: "yes" }],
    ["an unknown field", { email: "someone@example.com" }],
    ["an empty body", {}],
  ])("refuses %s and changes nothing", async (_, body) => {
    const me = await signInAsNewUser();

    const response = await patch(body);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(await storedSettings(me.id)).toEqual({
      leadDaysDefault: 7,
      emailPaused: false,
    });
  });

  it("refuses a body that is not JSON", async () => {
    await signInAsNewUser();

    const response = await patch("{");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("invalid_json");
  });

  it("needs a session", async () => {
    const response = await patch({ emailPaused: true });

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
  });
});
