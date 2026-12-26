import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { recurring } from "@/db/schema";
import { today } from "@/lib/dates";
import { toPaise } from "@/lib/money";
import { recurringPatch } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { notFound, route } from "@/server/http";
import { setPaused } from "@/server/recurring";

const own = (id: string, userId: string) => and(eq(recurring.id, id), eq(recurring.userId, userId));

/** Changes apply to future payments. Entries already posted stay as they are. */
export const PATCH = route({ body: recurringPatch }, async ({ body, params, userId }) => {
  const [found] = await db.select({ id: recurring.id }).from(recurring).where(own(params.id, userId));
  if (!found) throw notFound("That recurring payment");
  const set = { ...(body.amount !== undefined && { amountPaise: toPaise(body.amount) }), ...(body.description !== undefined && { description: body.description }) };
  if (Object.keys(set).length) await db.update(recurring).set(set).where(own(params.id, userId));
  if (body.paused !== undefined) await setPaused(userId, params.id, body.paused, today());
});
export const DELETE = route({}, async ({ params, userId }) => {
  const [row] = await db.delete(recurring).where(own(params.id, userId)).returning({ id: recurring.id });
  if (!row) throw notFound("That recurring payment");
  await audit(userId, "recurring.deleted", { entityId: row.id });
});
