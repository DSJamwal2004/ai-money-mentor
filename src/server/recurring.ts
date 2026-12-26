import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, recurring, transactions } from "@/db/schema";
import { merchantKey } from "@/lib/categories";
import { occurrence, type ISODate } from "@/lib/dates";
import { notFound } from "./http";

/**
 * Posts every occurrence due up to today. Runs when the app is opened, so no scheduler is needed. The row lock plus
 * the unique (rule, date) index make it safe to run from several requests at once.
 */
export async function postDue(userId: string, today: ISODate) {
  const rules = await db.select({ id: recurring.id, startsOn: recurring.startsOn, frequency: recurring.frequency, posted: recurring.posted, endsOn: recurring.endsOn })
    .from(recurring).where(and(eq(recurring.userId, userId), isNull(recurring.pausedAt)));
  const due = rules.filter((r) => { const next = occurrence(r.startsOn, r.frequency, r.posted); return next <= today && (!r.endsOn || next <= r.endsOn); });
  if (!due.length) return 0;
  // One statement each to lock, insert and update, however many rules are due: the database may be a long way away.
  return db.transaction(async (tx) => {
    const locked = await tx.select().from(recurring).where(inArray(recurring.id, due.map((r) => r.id))).orderBy(asc(recurring.id)).for("update");
    const rows: (typeof transactions.$inferInsert)[] = [];
    const posted: { id: string; n: number }[] = [];
    for (const r of locked) {
      if (r.pausedAt) continue;
      let n = r.posted;
      for (let d = occurrence(r.startsOn, r.frequency, n); d <= today && (!r.endsOn || d <= r.endsOn); d = occurrence(r.startsOn, r.frequency, ++n))
        rows.push({ userId, categoryId: r.categoryId, kind: r.kind, amountPaise: r.amountPaise, occurredOn: d, description: r.description, merchantKey: merchantKey(r.description), method: r.method, source: "recurring", recurringId: r.id });
      if (n > r.posted) posted.push({ id: r.id, n });
    }
    if (!rows.length) return 0;
    for (let k = 0; k < rows.length; k += 1000) await tx.insert(transactions).values(rows.slice(k, k + 1000)).onConflictDoNothing();
    const counts = sql.join(posted.map((p) => sql`when ${p.id}::uuid then ${p.n}::int`), sql` `);
    await tx.update(recurring).set({ posted: sql`case ${recurring.id} ${counts} end` }).where(inArray(recurring.id, posted.map((p) => p.id)));
    return rows.length;
  });
}

export async function listRecurring(userId: string) {
  const rows = await db.select({ rule: recurring, category: categories.name, icon: categories.icon, group: categories.group })
    .from(recurring).innerJoin(categories, eq(categories.id, recurring.categoryId))
    .where(eq(recurring.userId, userId)).orderBy(asc(recurring.createdAt), asc(recurring.startsOn), asc(recurring.description));
  return rows.map(({ rule: r, ...c }) => {
    const next = occurrence(r.startsOn, r.frequency, r.posted);
    return { ...r, ...c, next: r.pausedAt || (r.endsOn && next > r.endsOn) ? null : next };
  });
}
export type RecurringItem = Awaited<ReturnType<typeof listRecurring>>[number];

/** Payments still to come between two dates, in date order. */
export function upcomingFrom(rules: RecurringItem[], after: ISODate, until: ISODate) {
  const out: { ruleId: string; date: ISODate; description: string; amountPaise: number; kind: "income" | "expense"; group: string; category: string; categoryId: string; icon: string }[] = [];
  for (const r of rules) {
    if (!r.next) continue;
    for (let n = r.posted, d = occurrence(r.startsOn, r.frequency, n); d <= until && (!r.endsOn || d <= r.endsOn); d = occurrence(r.startsOn, r.frequency, ++n))
      if (d > after) out.push({ ruleId: r.id, date: d, description: r.description, amountPaise: r.amountPaise, kind: r.kind, group: r.group, category: r.category, categoryId: r.categoryId, icon: r.icon });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Pausing keeps the history. Resuming continues from the next date instead of back-filling the gap. */
export async function setPaused(userId: string, id: string, paused: boolean, today: ISODate) {
  const [r] = await db.select().from(recurring).where(and(eq(recurring.id, id), eq(recurring.userId, userId)));
  if (!r) throw notFound("That recurring payment");
  let posted = r.posted;
  if (!paused && r.pausedAt) while (occurrence(r.startsOn, r.frequency, posted) < today) posted++;
  await db.update(recurring).set({ pausedAt: paused ? sql`now()` : null, posted }).where(eq(recurring.id, id));
}
