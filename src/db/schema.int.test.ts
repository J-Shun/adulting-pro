// Database rules that the application code relies on but does not enforce
// itself: checked against the migrated test database.
import { describe, expect, it } from "vitest";

import { createTestUser } from "@/test/db/test-users";

import { db } from "./index";
import { maintenanceItems, maintenanceLogs } from "./schema";

async function newItem() {
  const owner = await createTestUser();
  const [item] = await db
    .insert(maintenanceItems)
    .values({ userId: owner.id, title: "換濾網", kind: "recurring" })
    .returning();
  return { owner, item: item! };
}

describe("maintenance_logs", () => {
  it("records a completion that had no due date before it", async () => {
    const { owner, item } = await newItem();

    const [log] = await db
      .insert(maintenanceLogs)
      .values({
        itemId: item.id,
        userId: owner.id,
        completedOn: "2026-04-10",
        dueBefore: null,
        dueAfter: "2026-07-10",
        anchorDayBefore: null,
      })
      .returning();

    expect(log).toMatchObject({ dueBefore: null, anchorDayBefore: null });
  });

  it("rejects an anchor day outside 1–31", async () => {
    const { owner, item } = await newItem();

    await expect(
      db.insert(maintenanceLogs).values({
        itemId: item.id,
        userId: owner.id,
        completedOn: "2026-04-10",
        dueAfter: "2026-07-10",
        anchorDayBefore: 32,
      }),
    ).rejects.toMatchObject({
      cause: { constraint: "maintenance_logs_anchor_day_before_check" },
    });
  });
});
