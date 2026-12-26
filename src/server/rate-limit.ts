import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

/** Fixed-window counter in Postgres, so limits hold across serverless instances. One atomic statement. */
export async function limit(key: string, max: number, seconds: number) {
  const resets = sql`now() + make_interval(secs => ${seconds})`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetsAt: resets as never })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetsAt} <= now() then 1 else ${rateLimits.count} + 1 end`,
        resetsAt: sql`case when ${rateLimits.resetsAt} <= now() then ${resets} else ${rateLimits.resetsAt} end`,
      },
    })
    .returning({ count: rateLimits.count, wait: sql<string>`ceil(extract(epoch from ${rateLimits.resetsAt} - now()))` });
  if (Math.random() < 0.01) await db.delete(rateLimits).where(lt(rateLimits.resetsAt, new Date()));
  return { ok: row.count <= max, remaining: Math.max(0, max - row.count), retryAfter: Math.max(1, Number(row.wait)) };
}
