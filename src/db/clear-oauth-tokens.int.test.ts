// Migration 0007 clears the Google tokens stored before the app stopped
// storing them. The global setup runs it on an empty database, so this test
// runs its SQL again on rows that still hold tokens.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { account } from "@/db/schema";
import { createTestUser } from "@/test/db/test-users";

const migration = await readFile(
  new URL("./migrations/0007_clear_oauth_tokens.sql", import.meta.url),
  "utf8",
);

describe("migration 0007_clear_oauth_tokens", () => {
  it("clears stored Google tokens and keeps the account", async () => {
    const owner = await createTestUser();
    const accountId = randomUUID();
    await db.insert(account).values({
      accountId,
      providerId: "google",
      userId: owner.id,
      accessToken: "access",
      refreshToken: "refresh",
      idToken: "id",
      accessTokenExpiresAt: new Date(),
      refreshTokenExpiresAt: new Date(),
      scope: "openid,email,profile",
      updatedAt: new Date(),
    });

    await db.execute(sql.raw(migration));

    const [row] = await db
      .select()
      .from(account)
      .where(eq(account.accountId, accountId));
    expect(row).toMatchObject({
      providerId: "google",
      userId: owner.id,
      scope: "openid,email,profile",
      accessToken: null,
      refreshToken: null,
      idToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
    });
  });
});
