import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { categories, imports, transactions, type Category } from "@/db/schema";
import { FALLBACK, guessCategoryName, merchantKey, type Kind } from "@/lib/categories";
import { toPaise } from "@/lib/money";
import type { ISODate } from "@/lib/dates";

export interface TransactionFilter {
  text?: string;
  categoryId?: string;
  kind?: Kind;
  from?: ISODate;
  to?: ISODate;
  minPaise?: number;
  maxPaise?: number;
  importId?: string;
  sort?: "newest" | "oldest" | "largest";
}
const where = (userId: string, f: TransactionFilter) => {
  const parts: (SQL | undefined)[] = [eq(transactions.userId, userId)];
  if (f.text) {
    const like = `%${f.text.replace(/[\\%_]/g, "\\$&")}%`;
    parts.push(or(ilike(transactions.description, like), ilike(transactions.note, like)));
  }
  if (f.categoryId) parts.push(eq(transactions.categoryId, f.categoryId));
  if (f.kind) parts.push(eq(transactions.kind, f.kind));
  if (f.from) parts.push(gte(transactions.occurredOn, f.from));
  if (f.to) parts.push(lte(transactions.occurredOn, f.to));
  if (f.minPaise) parts.push(gte(transactions.amountPaise, f.minPaise));
  if (f.maxPaise) parts.push(lte(transactions.amountPaise, f.maxPaise));
  if (f.importId) parts.push(eq(transactions.importId, f.importId));
  return and(...parts);
};

export async function listTransactions(userId: string, f: TransactionFilter, page = 1, size = 50) {
  const order = f.sort === "largest" ? [desc(transactions.amountPaise)] : f.sort === "oldest" ? [asc(transactions.occurredOn), asc(transactions.createdAt)] : [desc(transactions.occurredOn), desc(transactions.createdAt)];
  const [items, [agg]] = await Promise.all([
    db.select({
      id: transactions.id, kind: transactions.kind, amountPaise: transactions.amountPaise, occurredOn: transactions.occurredOn, description: transactions.description,
      note: transactions.note, method: transactions.method, source: transactions.source, categoryId: transactions.categoryId, category: categories.name, icon: categories.icon, group: categories.group,
    }).from(transactions).innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(where(userId, f)).orderBy(...order, asc(transactions.id)).limit(size).offset((page - 1) * size),
    db.select({
      count: sql`count(*)`.mapWith(Number),
      income: sql`coalesce(sum(${transactions.amountPaise}) filter (where ${transactions.kind} = 'income'), 0)`.mapWith(Number),
      expense: sql`coalesce(sum(${transactions.amountPaise}) filter (where ${transactions.kind} = 'expense'), 0)`.mapWith(Number),
    }).from(transactions).where(where(userId, f)),
  ]);
  return { items, page, pages: Math.max(1, Math.ceil(agg.count / size)), ...agg };
}
export type TransactionItem = Awaited<ReturnType<typeof listTransactions>>["items"][number];

export const listCategories = (userId: string, withArchived = false) =>
  db.select().from(categories).where(and(eq(categories.userId, userId), withArchived ? undefined : isNull(categories.archivedAt))).orderBy(asc(categories.createdAt), asc(categories.name));

/** The user's latest choice for the same merchant, then keywords, then the catch-all category. */
export async function suggestCategories(userId: string, items: { description: string; kind: Kind }[]): Promise<Category[]> {
  const cats = await listCategories(userId);
  const keys = [...new Set(items.map((i) => merchantKey(i.description)).filter(Boolean))];
  const history = keys.length
    ? await db.selectDistinctOn([transactions.merchantKey, transactions.kind], { key: transactions.merchantKey, kind: transactions.kind, categoryId: transactions.categoryId })
        .from(transactions).where(and(eq(transactions.userId, userId), inArray(transactions.merchantKey, keys)))
        .orderBy(transactions.merchantKey, transactions.kind, desc(transactions.updatedAt))
    : [];
  const learned = new Map(history.map((h) => [`${h.kind}:${h.key}`, h.categoryId]));
  const byId = new Map(cats.map((c) => [c.id, c]));
  const named = (kind: Kind, name: string) => cats.find((c) => c.kind === kind && c.name === name);
  return items.map(({ description, kind }) =>
    byId.get(learned.get(`${kind}:${merchantKey(description)}`) ?? "") ?? named(kind, guessCategoryName(description, kind)) ?? named(kind, FALLBACK[kind]) ?? cats.find((c) => c.kind === kind)!,
  );
}

export interface NewTransaction {
  kind: Kind;
  amount: number; // rupees
  date: ISODate;
  description: string;
  categoryId: string;
  note?: string | null;
  method?: "upi" | "card" | "bank" | "cash" | "other";
}
export const toRow = (userId: string, t: NewTransaction) => ({
  userId, kind: t.kind, amountPaise: toPaise(t.amount), occurredOn: t.date, description: t.description, merchantKey: merchantKey(t.description),
  categoryId: t.categoryId, note: t.note || null, method: t.method ?? ("upi" as const),
});

const fingerprint = (t: { date: string; paise: number; kind: string; description: string }) => `${t.date}|${t.kind}|${t.paise}|${merchantKey(t.description)}`;

/** Marks rows already recorded. Counts matter: two equal bus fares in the file and one on record leaves one new. */
export async function markDuplicates<T extends { date: ISODate; amount: number; kind: Kind; description: string }>(userId: string, rows: T[], tx: Tx = db): Promise<(T & { duplicate: boolean })[]> {
  if (!rows.length) return [];
  const dates = rows.map((r) => r.date).sort();
  const existing = await tx.select({ date: transactions.occurredOn, paise: transactions.amountPaise, kind: transactions.kind, description: transactions.description })
    .from(transactions).where(where(userId, { from: dates[0], to: dates[dates.length - 1] }));
  const seen = new Map<string, number>();
  for (const e of existing) seen.set(fingerprint(e), (seen.get(fingerprint(e)) ?? 0) + 1);
  return rows.map((r) => {
    const key = fingerprint({ ...r, paise: toPaise(r.amount) });
    const n = seen.get(key) ?? 0;
    if (n > 0) seen.set(key, n - 1);
    return { ...r, duplicate: n > 0 };
  });
}

export async function importTransactions(userId: string, filename: string, rows: NewTransaction[], skipped: number) {
  return db.transaction(async (tx) => {
    const [batch] = await tx.insert(imports).values({ userId, filename, imported: rows.length, skipped }).returning();
    for (let i = 0; i < rows.length; i += 500)
      await tx.insert(transactions).values(rows.slice(i, i + 500).map((r) => ({ ...toRow(userId, { ...r, method: r.method ?? "bank" }), source: "import" as const, importId: batch.id })));
    return batch;
  });
}
