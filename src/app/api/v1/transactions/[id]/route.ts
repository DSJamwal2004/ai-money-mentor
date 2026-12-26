import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { transactionSchema } from "@/lib/schemas";
import { audit } from "@/server/audit";
import { notFound, route } from "@/server/http";
import { toRow } from "@/server/transactions";

const own = (id: string, userId: string) => and(eq(transactions.id, id), eq(transactions.userId, userId));

export const PUT = route({ body: transactionSchema }, async ({ body, params, userId }) => {
  const [row] = await db.update(transactions).set({ ...toRow(userId, body), updatedAt: new Date() }).where(own(params.id, userId)).returning({ id: transactions.id });
  if (!row) throw notFound("That entry");
  return row;
});
export const DELETE = route({}, async ({ params, userId }) => {
  const [row] = await db.delete(transactions).where(own(params.id, userId)).returning({ id: transactions.id });
  if (!row) throw notFound("That entry");
  await audit(userId, "transaction.deleted", { entityId: row.id });
});
