import { db } from "@/db";
import { goals } from "@/db/schema";
import { today } from "@/lib/dates";
import { toPaise } from "@/lib/money";
import { goalSchema } from "@/lib/schemas";
import { goalList } from "@/server/analytics";
import { json, route } from "@/server/http";

export const GET = route({}, async ({ userId }) => ({ items: await goalList(userId, today()) }));
export const POST = route({ body: goalSchema }, async ({ body, userId }) => {
  const [row] = await db.insert(goals).values({ userId, name: body.name, kind: body.kind, targetPaise: toPaise(body.target), targetDate: body.targetDate ?? null }).returning({ id: goals.id });
  return json(row, 201);
});
