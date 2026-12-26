import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goals } from "@/db/schema";
import { toPaise } from "@/lib/money";
import { goalSchema } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { notFound, route } from "@/server/http";

const own = (id: string, userId: string) => and(eq(goals.id, id), eq(goals.userId, userId));

export const PUT = route({ body: goalSchema }, async ({ body, params, userId }) => {
  const [row] = await db.update(goals).set({ name: body.name, kind: body.kind, targetPaise: toPaise(body.target), targetDate: body.targetDate ?? null }).where(own(params.id, userId)).returning({ id: goals.id });
  if (!row) throw notFound("That goal");
  return row;
});
export const DELETE = route({}, async ({ params, userId }) => {
  const [row] = await db.delete(goals).where(own(params.id, userId)).returning({ id: goals.id });
  if (!row) throw notFound("That goal");
  await audit(userId, "goal.deleted", { entityId: row.id });
});
