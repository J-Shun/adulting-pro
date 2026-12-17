// Smoke test for the integration test setup itself: the tests talk to the
// migrated test database, never the development one.
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { maintenanceItems, user } from "@/db/schema";

import { createTestUser } from "./test-users";

describe("integration test database", () => {
  it("is the _test database, not the development one", async () => {
    const result = await db.execute<{ name: string }>(
      sql`select current_database() as name`,
    );

    expect(result.rows[0]?.name).toMatch(/_test$/);
  });

  it("has the migrated schema, with the user defaults applied", async () => {
    const created = await createTestUser();

    expect(created.digestPaused).toBe(false);
    expect(created.status).toBe("active");
  });

  it("cascades a user's deletion to their reminders", async () => {
    const owner = await createTestUser();
    await db
      .insert(maintenanceItems)
      .values({ userId: owner.id, title: "換冷氣濾網", kind: "recurring" });

    await db.delete(user).where(eq(user.id, owner.id));

    const left = await db
      .select()
      .from(maintenanceItems)
      .where(eq(maintenanceItems.userId, owner.id));
    expect(left).toEqual([]);
  });
});
