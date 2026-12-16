// Drops, recreates and migrates a throwaway database. Shared by the
// integration tests (adulting_pro_test, see ./global-setup.ts) and the
// Playwright tests (adulting_pro_e2e, see e2e/global-setup.ts), which use
// different databases so both can run at the same time.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

/**
 * Every run starts from an empty database and also checks that the
 * committed migrations build the schema from scratch.
 *
 * `suffix` guards against a wrong URL: this drops the database, so anything
 * whose name does not clearly end in it (for example the development
 * database) is refused. The pattern also makes the name safe to put in SQL.
 */
export async function resetDatabase(
  databaseUrl: string,
  suffix: "_test" | "_e2e",
): Promise<void> {
  const url = new URL(databaseUrl);
  const databaseName = url.pathname.slice(1);

  if (!new RegExp(`^[a-z0-9_]+${suffix}$`).test(databaseName)) {
    throw new Error(
      `Refusing to reset "${databaseName}": the database name must end in "${suffix}".`,
    );
  }

  // CREATE/DROP DATABASE cannot run while connected to that database, so
  // connect to the server's default "postgres" database for this part.
  const adminUrl = new URL(databaseUrl);
  adminUrl.pathname = "/postgres";
  const admin = new Client({ connectionString: adminUrl.toString() });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      `Cannot reach Postgres at ${url.host}. Run \`docker compose up -d\` first.`,
      { cause: error },
    );
  }
  try {
    // WITH (FORCE) closes connections left over from an aborted run.
    await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await admin.end();
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await migrate(drizzle({ client }), {
      migrationsFolder: "./src/db/migrations",
    });
  } finally {
    await client.end();
  }
}
