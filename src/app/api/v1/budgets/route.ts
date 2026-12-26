import { db } from "@/db";
import { budgets } from "@/db/schema";
import { monthOf, monthStart, today } from "@/lib/dates";
import { toPaise } from "@/lib/money";
import { budgetSchema } from "@/lib/schemas";
import { budgetStatus } from "@/server/analytics";
import { route } from "@/server/http";

export const GET = route({}, async ({ query, userId }) => {
  const m = query.get("month");
  return { items: await budgetStatus(userId, m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : monthOf(today()), today()) };
});
/** Sets the limit from this month onwards. Earlier months keep the limit they had. Zero removes the budget. */
export const PUT = route({ body: budgetSchema }, async ({ body, userId }) => {
  const limitPaise = toPaise(body.limit);
  await db.insert(budgets).values({ userId, categoryId: body.categoryId, fromMonth: monthStart(body.month), limitPaise })
    .onConflictDoUpdate({ target: [budgets.userId, budgets.categoryId, budgets.fromMonth], set: { limitPaise } });
});
