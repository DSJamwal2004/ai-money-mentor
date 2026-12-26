import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pool?: pg.Pool };

/** Created on first use, so `next build` does not need a database. */
function pool() {
  if (!globalForDb.pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set. See .env.example.");
    globalForDb.pool = new pg.Pool({ connectionString, max: Number(process.env.DATABASE_POOL_MAX ?? 5), idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000 });
    globalForDb.pool.on("error", (e) => console.error(JSON.stringify({ level: "error", event: "db_pool_error", message: e.message })));
  }
  return globalForDb.pool;
}

export type DB = NodePgDatabase<typeof schema>;
let instance: DB | undefined;
export const db = new Proxy({} as DB, {
  get(_, key) {
    instance ??= drizzle(pool(), { schema });
    const value = Reflect.get(instance, key);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
export type Tx = DB | Parameters<Parameters<DB["transaction"]>[0]>[0];
export const closeDb = async () => { await globalForDb.pool?.end(); globalForDb.pool = undefined; instance = undefined; };
