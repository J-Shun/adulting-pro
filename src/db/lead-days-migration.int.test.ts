// Migration 0004 copies the user's default lead days onto every item that had
// none, before the default is dropped. This checks, on a database of its own
// migrated only up to 0003, that no item changes status on any day.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  addDays,
  computeStatus,
  type DateEngineItem,
  type ItemStatus,
} from "@/lib/date";

const MIGRATIONS = path.resolve("src/db/migrations");

const testUrl = new URL(process.env.DATABASE_URL!);
// The name ends in "_test", so a wrong URL can never point this at dev data.
const databaseName = `${testUrl.pathname.slice(1).replace(/_test$/, "")}_migrations_test`;
const databaseUrl = new URL(testUrl);
databaseUrl.pathname = `/${databaseName}`;
const adminUrl = new URL(testUrl);
adminUrl.pathname = "/postgres";

let client: Client;
let folder: string;

async function admin(sql: string) {
  const connection = new Client({ connectionString: adminUrl.toString() });
  await connection.connect();
  try {
    await connection.query(sql);
  } finally {
    await connection.end();
  }
}

/** Applies the committed migrations up to and including `lastTag`. */
async function migrateThrough(lastTag: string) {
  const journal = JSON.parse(
    fs.readFileSync(path.join(MIGRATIONS, "meta/_journal.json"), "utf8"),
  ) as { entries: { tag: string }[] };
  const last = journal.entries.findIndex(({ tag }) => tag === lastTag);
  expect(last).toBeGreaterThanOrEqual(0);
  const entries = journal.entries.slice(0, last + 1);

  fs.mkdirSync(path.join(folder, "meta"), { recursive: true });
  fs.writeFileSync(
    path.join(folder, "meta/_journal.json"),
    JSON.stringify({ ...journal, entries }),
  );
  for (const { tag } of entries) {
    fs.copyFileSync(
      path.join(MIGRATIONS, `${tag}.sql`),
      path.join(folder, `${tag}.sql`),
    );
  }
  await migrate(drizzle({ client }), { migrationsFolder: folder });
}

type ItemRow = Omit<DateEngineItem, "leadDays"> & {
  id: string;
  leadDays: number | null;
  userId: string;
};

const ITEM_COLUMNS = `
  id, user_id AS "userId", kind, recurrence_mode AS "recurrenceMode",
  interval_value AS "intervalValue", interval_unit AS "intervalUnit",
  to_char(next_due_date, 'YYYY-MM-DD') AS "nextDueDate",
  anchor_day AS "anchorDay", lead_days AS "leadDays", lifecycle,
  email_enabled AS "digestEnabled"`;

async function items(): Promise<ItemRow[]> {
  const { rows } = await client.query<ItemRow>(
    `SELECT ${ITEM_COLUMNS} FROM maintenance_items ORDER BY id`,
  );
  return rows;
}

// Every day from 400 days before each due date to 10 days after it: before,
// at and after d = N for any N up to a year, d = 0 and the overdue days.
function statusesByDay(item: DateEngineItem): ItemStatus[] {
  const due = item.nextDueDate ?? "2026-12-15";
  return Array.from({ length: 411 }, (_, k) =>
    computeStatus(item, addDays(due, k - 400)),
  );
}

beforeAll(async () => {
  await admin(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  await admin(`CREATE DATABASE "${databaseName}"`);
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "migrations-"));
  client = new Client({ connectionString: databaseUrl.toString() });
  await client.connect();
});

afterAll(async () => {
  await client?.end();
  if (folder) fs.rmSync(folder, { recursive: true, force: true });
  await admin(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
});

describe("0004_require_lead_days", () => {
  it("gives every item the lead days it used, so no status changes", async () => {
    await migrateThrough("0003_digest_skipped_status");

    const {
      rows: [weekly, fortnightly],
    } = await client.query<{ id: string }>(
      `INSERT INTO "user" (name, email, lead_days_default) VALUES
         ('Weekly', 'weekly@example.test', 7),
         ('Fortnightly', 'fortnightly@example.test', 14)
       RETURNING id`,
    );
    for (const owner of [weekly!.id, fortnightly!.id]) {
      await client.query(
        `INSERT INTO maintenance_items
           (user_id, title, kind, recurrence_mode, interval_value,
            interval_unit, next_due_date, anchor_day, lead_days, lifecycle)
         VALUES
           ($1, 'own default', 'one_time', NULL, NULL, NULL, '2027-01-10', NULL, NULL, 'active'),
           ($1, 'own default, monthly', 'recurring', 'fixed_due_date', 1, 'month', '2027-01-31', 31, NULL, 'active'),
           ($1, 'not set up', 'one_time', NULL, NULL, NULL, NULL, NULL, NULL, 'active'),
           ($1, 'disabled', 'one_time', NULL, NULL, NULL, '2026-12-01', NULL, NULL, 'disabled'),
           ($1, 'same day', 'one_time', NULL, NULL, NULL, '2027-01-10', NULL, 0, 'active'),
           ($1, 'a year ahead', 'one_time', NULL, NULL, NULL, '2027-06-30', NULL, 365, 'active')`,
        [owner],
      );
    }

    // Before: N was the item's own lead days or its owner's default.
    const defaults = new Map([
      [weekly!.id, 7],
      [fortnightly!.id, 14],
    ]);
    const before = new Map(
      (await items()).map((item) => {
        const leadDays = item.leadDays ?? defaults.get(item.userId)!;
        return [
          item.id,
          { leadDays, statuses: statusesByDay({ ...item, leadDays }) },
        ];
      }),
    );

    await migrateThrough("0004_require_lead_days");

    const after = await items();
    expect(after).toHaveLength(12);
    for (const item of after) {
      const { leadDays } = item;
      expect(leadDays).not.toBeNull();
      expect({
        leadDays,
        statuses: statusesByDay({ ...item, leadDays: leadDays! }),
      }).toEqual(before.get(item.id));
    }
  });

  it("makes lead days required, 7 when left out", async () => {
    // Already applied by the test above; running it again changes nothing.
    await migrateThrough("0004_require_lead_days");
    const {
      rows: [owner],
    } = await client.query<{ id: string }>(
      `INSERT INTO "user" (name, email) VALUES ('New', 'new@example.test')
       RETURNING id`,
    );
    const {
      rows: [created],
    } = await client.query<{ leadDays: number }>(
      `INSERT INTO maintenance_items (user_id, title, kind)
       VALUES ($1, 'manual', 'one_time') RETURNING lead_days AS "leadDays"`,
      [owner!.id],
    );
    expect(created!.leadDays).toBe(7);

    await expect(
      client.query(
        `INSERT INTO maintenance_items (user_id, title, kind, lead_days)
         VALUES ($1, 'no lead days', 'one_time', NULL)`,
        [owner!.id],
      ),
    ).rejects.toThrow(/null value in column "lead_days"/);
  });
});
