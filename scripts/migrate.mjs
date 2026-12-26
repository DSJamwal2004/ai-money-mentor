// Applies pending SQL migrations from ./drizzle. With --if-production it only runs for Vercel production builds,
// so preview deployments never change the production schema.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

if (process.argv.includes("--if-production") && process.env.VERCEL_ENV !== "production") {
  console.log("Not a production build: migrations skipped.");
  process.exit(0);
}
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. See .env.example.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("select pg_advisory_lock(727274)"); // two builds at once take turns
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("Database is up to date.");
} finally {
  await client.end();
}
