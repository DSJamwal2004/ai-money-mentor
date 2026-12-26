import { z } from "zod";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { isISODate } from "@/lib/dates";
import { transactionSchema } from "@/lib/schemas";
import { json, route, validate } from "@/server/http";
import { listTransactions, toRow } from "@/server/transactions";

const optionalDate = z.string().refine(isISODate, "Use YYYY-MM-DD").optional();
const listSchema = z.object({
  q: z.string().max(80).optional(), category: z.uuid().optional(), kind: z.enum(["income", "expense"]).optional(), from: optionalDate, to: optionalDate,
  sort: z.enum(["newest", "oldest", "largest"]).optional(), page: z.coerce.number().int().min(1).max(10_000).default(1), size: z.coerce.number().int().min(1).max(100).default(50),
});

export const GET = route({}, async ({ query, userId }) => {
  const f = validate(listSchema, Object.fromEntries(query)) as z.output<typeof listSchema>;
  return listTransactions(userId, { text: f.q, categoryId: f.category, kind: f.kind, from: f.from, to: f.to, sort: f.sort }, f.page, f.size);
});

export const POST = route({ body: transactionSchema }, async ({ body, userId }) => {
  const [row] = await db.insert(transactions).values(toRow(userId, body)).returning({ id: transactions.id });
  return json(row, 201);
});
