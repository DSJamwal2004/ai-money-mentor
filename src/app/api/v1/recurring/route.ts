import { db } from "@/db";
import { recurring } from "@/db/schema";
import { today } from "@/lib/dates";
import { toPaise } from "@/lib/money";
import { recurringSchema } from "@/lib/schemas";
import { json, route } from "@/server/http";
import { listRecurring, postDue } from "@/server/recurring";

export const GET = route({}, async ({ userId }) => ({ items: await listRecurring(userId) }));
export const POST = route({ body: recurringSchema }, async ({ body, userId }) => {
  const { amount, ...rest } = body;
  const [row] = await db.insert(recurring).values({ ...rest, endsOn: rest.endsOn ?? null, userId, amountPaise: toPaise(amount) }).returning({ id: recurring.id });
  const posted = await postDue(userId, today());
  return json({ ...row, posted }, 201);
});
