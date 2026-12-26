import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { debts } from "@/db/schema";
import { toPaise } from "@/lib/money";
import { debtSchema } from "@/lib/schemas";
import { notFound, route } from "@/server/http";

const own = (id: string, userId: string) => and(eq(debts.id, id), eq(debts.userId, userId));

export const PUT = route({ body: debtSchema }, async ({ body, params, userId }) => {
  const [row] = await db.update(debts).set({ name: body.name, annualRate: body.annualRate, balancePaise: toPaise(body.balance), minPaymentPaise: toPaise(body.minPayment) }).where(own(params.id, userId)).returning({ id: debts.id });
  if (!row) throw notFound("That debt");
  return row;
});
export const DELETE = route({}, async ({ params, userId }) => {
  const [row] = await db.delete(debts).where(own(params.id, userId)).returning({ id: debts.id });
  if (!row) throw notFound("That debt");
});
