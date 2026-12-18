// Reads what the server stored for a user, to check what the screen alone
// cannot prove (one batch only, no rows left after deletion).
import { count, eq } from "drizzle-orm";

import { db, schema } from "./db";

export async function findUserId(email: string): Promise<string | undefined> {
  const [row] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, email));
  return row?.id;
}

/** How many rows of each table belong to the user. */
export async function countRows(userId: string) {
  const countOf = async (
    table:
      | typeof schema.maintenanceItems
      | typeof schema.maintenanceLogs
      | typeof schema.starterPackBatches
      | typeof schema.digests,
  ) => {
    const [row] = await db
      .select({ n: count() })
      .from(table)
      .where(eq(table.userId, userId));
    return row?.n ?? 0;
  };
  const [sessions] = await db
    .select({ n: count() })
    .from(schema.session)
    .where(eq(schema.session.userId, userId));

  return {
    reminders: await countOf(schema.maintenanceItems),
    completions: await countOf(schema.maintenanceLogs),
    batches: await countOf(schema.starterPackBatches),
    digests: await countOf(schema.digests),
    sessions: sessions?.n ?? 0,
  };
}

/** The user's LINE link as stored, or undefined when not linked. */
export async function findLineLink(userId: string) {
  const [row] = await db
    .select()
    .from(schema.lineLinks)
    .where(eq(schema.lineLinks.userId, userId));
  return row;
}
