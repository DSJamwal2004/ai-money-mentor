import { toCSV } from "@/lib/csv";
import { today } from "@/lib/dates";
import { toRupees } from "@/lib/money";
import { audit } from "@/server/audit";
import { route } from "@/server/http";
import { listTransactions } from "@/server/transactions";

export const GET = route({ limit: { name: "export", max: 20, seconds: 3600 } }, async ({ userId }) => {
  const { items } = await listTransactions(userId, {}, 1, 100_000);
  const csv = toCSV([["Date", "Description", "Category", "Type", "Amount", "Paid by", "Note"], ...items.map((t) => [t.occurredOn, t.description, t.category, t.kind, toRupees(t.amountPaise), t.method, t.note])]);
  await audit(userId, "transactions.exported");
  return new Response("\uFEFF" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="transactions-${today()}.csv"`, "Cache-Control": "no-store" } });
});
