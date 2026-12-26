import type { Metadata } from "next";
import { TOOLS, type ToolKey } from "@/components/plan-tools";
import { PlanView } from "@/components/plan-view";
import { averages, debtList, getProfile, goalList } from "@/server/analytics";
import { open } from "@/server/open";

export const metadata: Metadata = { title: "Plan" };

export default async function Plan({ searchParams }: { searchParams: Promise<{ tool?: string | string[] }> }) {
  const { userId, today } = await open();
  const { tool } = await searchParams;
  const [avg, debts, goals, profile] = await Promise.all([averages(userId, today), debtList(userId), goalList(userId, today), getProfile(userId)]);
  const age = profile.birthYear ? Number(today.slice(0, 4)) - profile.birthYear : null;
  return (
    <PlanView
      tool={TOOLS.some(([k]) => k === tool) ? (tool as ToolKey) : "what-if"}
      debts={debts}
      facts={{
        months: avg.months, income: avg.income / 100, spending: avg.spending / 100, saved: avg.saved / 100, age,
        liquid: (profile.liquidSavingsPaise ?? 0) / 100, investments: (profile.investmentsPaise ?? 0) / 100,
        categories: avg.byCategory.filter((c) => c.group !== "saving" && c.average >= 10_000).map((c) => ({ id: c.categoryId, name: c.name, group: c.group, average: Math.round(c.average / 100) })),
        goals: goals.filter((g) => g.remaining > 0).map((g) => ({ id: g.id, name: g.name, remaining: g.remaining / 100, pace: g.monthlyPace / 100 })),
      }}
    />
  );
}
