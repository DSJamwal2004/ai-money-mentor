import { db } from "@/db";
import { categories } from "@/db/schema";
import { categorySchema } from "@/lib/schemas";
import { json, route } from "@/server/http";
import { listCategories } from "@/server/transactions";

export const GET = route({}, async ({ userId }) => ({ items: await listCategories(userId) }));
export const POST = route({ body: categorySchema }, async ({ body, userId }) => {
  const [row] = await db.insert(categories).values({ ...body, userId }).returning();
  return json(row, 201);
});
