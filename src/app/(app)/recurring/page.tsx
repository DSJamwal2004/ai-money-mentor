import type { Metadata } from "next";
import { RecurringView } from "@/components/recurring-view";
import { monthlyRecurring } from "@/server/analytics";
import { open } from "@/server/open";
import { listRecurring } from "@/server/recurring";

export const metadata: Metadata = { title: "Recurring" };

export default async function Recurring() {
  const { userId, today } = await open();
  const items = await listRecurring(userId);
  return <RecurringView items={items} today={today} income={monthlyRecurring(items, "income")} expense={monthlyRecurring(items, "expense")} />;
}
