import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, budgets, categories, contributions, conversations, debts, goals, imports, messages, profiles, recurring, transactions, users } from "@/db/schema";

/** Everything held about a user, except the password hash and session tokens. Amounts are in paise, as stored. */
export async function exportAll(userId: string) {
  const [user] = await db.select({ email: users.email, name: users.name, createdAt: users.createdAt }).from(users).where(eq(users.id, userId));
  const [profile, cats, tx, bud, gls, rec, dbt, imp, conv, log] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)),
    db.select().from(categories).where(eq(categories.userId, userId)),
    db.select().from(transactions).where(eq(transactions.userId, userId)).orderBy(asc(transactions.occurredOn)),
    db.select().from(budgets).where(eq(budgets.userId, userId)),
    db.select().from(goals).where(eq(goals.userId, userId)),
    db.select().from(recurring).where(eq(recurring.userId, userId)),
    db.select().from(debts).where(eq(debts.userId, userId)),
    db.select().from(imports).where(eq(imports.userId, userId)),
    db.select().from(conversations).where(eq(conversations.userId, userId)),
    db.select().from(auditLog).where(eq(auditLog.userId, userId)).orderBy(asc(auditLog.createdAt)),
  ]);
  const deposits = gls.length ? await db.select().from(contributions).where(inArray(contributions.goalId, gls.map((g) => g.id))) : [];
  const chat = conv.length ? await db.select().from(messages).where(inArray(messages.conversationId, conv.map((c) => c.id))).orderBy(asc(messages.createdAt)) : [];
  return { exportedAt: new Date().toISOString(), amountsIn: "paise", user, profile: profile[0], categories: cats, transactions: tx, budgets: bud, goals: gls, goalContributions: deposits, recurring: rec, debts: dbt, imports: imp, conversations: conv, messages: chat, activity: log };
}
