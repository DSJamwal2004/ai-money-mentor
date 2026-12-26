import type { Metadata } from "next";
import { z } from "zod";
import { EntriesView } from "@/components/entries-view";
import { isISODate } from "@/lib/dates";
import { open } from "@/server/open";
import { listTransactions } from "@/server/transactions";

export const metadata: Metadata = { title: "Entries" };
const date = z.string().refine(isISODate).optional().catch(undefined);
const Query = z.object({ q: z.string().max(80).optional().catch(undefined), category: z.uuid().optional().catch(undefined), kind: z.enum(["income", "expense"]).optional().catch(undefined), from: date, to: date, sort: z.enum(["newest", "oldest", "largest"]).optional().catch(undefined), page: z.coerce.number().int().min(1).max(10_000).catch(1), import: z.string().optional().catch(undefined) });

export default async function Entries({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { userId } = await open();
  const f = Query.parse(await searchParams);
  const data = await listTransactions(userId, { text: f.q, categoryId: f.category, kind: f.kind, from: f.from, to: f.to, sort: f.sort }, f.page, 40);
  return <EntriesView data={data} filter={{ q: f.q, category: f.category, kind: f.kind, from: f.from, to: f.to, sort: f.sort }} openImport={Boolean(f.import)} />;
}
