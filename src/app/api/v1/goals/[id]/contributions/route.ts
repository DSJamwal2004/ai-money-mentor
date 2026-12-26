import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contributions, goals } from "@/db/schema";
import { formatWhole, toPaise } from "@/lib/money";
import { contributionSchema } from "@/lib/schemas";
import { ApiError, json, notFound, route } from "@/server/http";

/** Positive amounts add to the goal, negative ones take out. The goal row is locked so a balance cannot go below zero. */
export const POST = route({ body: contributionSchema }, async ({ body, params, userId }) => {
  const row = await db.transaction(async (tx) => {
    const [goal] = await tx.select({ id: goals.id }).from(goals).where(and(eq(goals.id, params.id), eq(goals.userId, userId))).for("update");
    if (!goal) throw notFound("That goal");
    const [{ saved }] = await tx.select({ saved: sql`coalesce(sum(${contributions.amountPaise}), 0)`.mapWith(Number) }).from(contributions).where(eq(contributions.goalId, goal.id));
    if (saved + toPaise(body.amount) < 0) throw new ApiError(422, "invalid", `This goal holds ${formatWhole(saved)}. You cannot take out more.`);
    return (await tx.insert(contributions).values({ goalId: goal.id, amountPaise: toPaise(body.amount), contributedOn: body.date }).returning({ id: contributions.id }))[0];
  });
  return json(row, 201);
});
