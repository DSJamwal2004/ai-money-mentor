import type { Metadata } from "next";
import { BudgetsView } from "@/components/budgets-view";
import { addMonths, monthOf } from "@/lib/dates";
import { averages, budgetStatus } from "@/server/analytics";
import { open } from "@/server/open";

export const metadata: Metadata = { title: "Budgets" };

export default async function Budgets({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const { userId, today } = await open();
  const now = monthOf(today);
  const asked = (await searchParams).month;
  const month = typeof asked === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked <= now && asked >= addMonths(now, -12) ? asked : now;
  const [items, avg] = await Promise.all([budgetStatus(userId, month, today), averages(userId, today)]);
  return <BudgetsView items={items} month={month} now={now} averages={avg.byCategory.map((c) => ({ categoryId: c.categoryId, average: c.average }))} months={avg.months} />;
}
