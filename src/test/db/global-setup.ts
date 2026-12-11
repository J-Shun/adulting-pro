// Vitest global setup for the "integration" project: runs once, in the main
// process, before any integration test file.
//
// It drops and recreates the test database, then applies the committed
// migrations in src/db/migrations. Every run therefore starts empty and also
// checks that the migrations build the schema from scratch.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import type { TestProject } from "vitest/node";

export default async function setup(project: TestProject) {
  // vitest.config.mts gives the integration project its database as
  // DATABASE_URL, the same variable src/db/index.ts reads in the tests.
  const testDatabaseUrl = project.config.env.DATABASE_URL;
  if (!testDatabaseUrl) {
    throw new Error("The integration project has no DATABASE_URL in its env");
  }
  const url = new URL(testDatabaseUrl);
  const databaseName = url.pathname.slice(1);

  // This setup drops the database. Refuse anything that is not clearly a
  // test database, so a wrong TEST_DATABASE_URL cannot wipe dev data.
  // The pattern also makes the name safe to put in SQL below.
  if (!/^[a-z0-9_]+_test$/.test(databaseName)) {
    throw new Error(
      `TEST_DATABASE_URL must name a database ending in "_test", got "${databaseName}".`,
    );
  }

  // CREATE/DROP DATABASE cannot run while connected to that database, so
  // connect to the server's default "postgres" database for this part.
  const adminUrl = new URL(testDatabaseUrl);
  adminUrl.pathname = "/postgres";
  const admin = new Client({ connectionString: adminUrl.toString() });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      `Cannot reach the test Postgres at ${url.host}. Run \`docker compose up -d\` first.`,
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

  const client = new Client({ connectionString: testDatabaseUrl });
  await client.connect();
  try {
    await migrate(drizzle({ client }), {
      migrationsFolder: "./src/db/migrations",
    });
  } finally {
    await client.end();
  }
}
