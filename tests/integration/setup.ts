import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/** Rebuilds a dedicated test database from the real migrations. Refuses any database not named *_test. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://amm:amm@localhost:5432/amm_test";
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL must point to a database whose name ends in _test");
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  await client.end();
  process.env.DATABASE_URL = url;
}
