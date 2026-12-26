import { db } from "@/db";
import { debts } from "@/db/schema";
import { toPaise } from "@/lib/money";
import { debtSchema } from "@/lib/schemas";
import { debtList } from "@/server/analytics";
import { json, route } from "@/server/http";

export const GET = route({}, async ({ userId }) => ({ items: await debtList(userId) }));
export const POST = route({ body: debtSchema }, async ({ body, userId }) => {
  const [row] = await db.insert(debts).values({ userId, name: body.name, annualRate: body.annualRate, balancePaise: toPaise(body.balance), minPaymentPaise: toPaise(body.minPayment) }).returning({ id: debts.id });
  return json(row, 201);
});
