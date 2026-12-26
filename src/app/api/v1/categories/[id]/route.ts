import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { FALLBACK } from "@/lib/categories";
import { categoryPatch } from "@/lib/schemas";
import { ApiError, notFound, route } from "@/server/http";

/** Categories are archived, not deleted, so past entries keep their meaning. */
export const PATCH = route({ body: categoryPatch }, async ({ body, params, userId }) => {
  const own = and(eq(categories.id, params.id), eq(categories.userId, userId));
  const [cat] = await db.select().from(categories).where(own);
  if (!cat) throw notFound("That category");
  if (cat.name === FALLBACK[cat.kind] && (body.archived || body.name)) throw new ApiError(422, "invalid", "This category is used when nothing else fits, so it has to stay.");
  if (cat.kind === "income" && body.group) throw new ApiError(422, "invalid", "Income categories have no group.");
  const { archived, ...rest } = body;
  const [row] = await db.update(categories).set({ ...rest, archivedAt: archived === undefined ? cat.archivedAt : archived ? new Date() : null }).where(own).returning();
  return row;
});
