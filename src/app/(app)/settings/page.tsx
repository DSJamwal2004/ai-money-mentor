import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SettingsView } from "@/components/settings-view";
import { getProfile } from "@/server/analytics";
import { engineFor } from "@/server/ai/mentor";
import { open } from "@/server/open";
import { listCategories } from "@/server/transactions";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const { userId, user } = await open();
  const [p, cats, engine, jar] = await Promise.all([getProfile(userId), listCategories(userId, true), engineFor(userId), cookies()]);
  const r = (n: number | null) => (n === null ? null : n / 100);
  return (
    <SettingsView
      user={{ name: user.name, email: user.email, demo: user.demo }}
      profile={{ birthYear: p.birthYear, dependents: p.dependents, liquidSavings: r(p.liquidSavingsPaise), investments: r(p.investmentsPaise), termCover: r(p.termCoverPaise), healthCover: r(p.healthCoverPaise), emergencyMonths: p.emergencyMonths, budgetAlertPercent: p.budgetAlertPercent }}
      categories={cats.map((c) => ({ id: c.id, name: c.name, kind: c.kind, group: c.group, icon: c.icon, archived: c.archivedAt !== null }))}
      engine={{ available: engine.available, consented: engine.consented }}
      theme={jar.get("theme")?.value === "dark" ? "dark" : "light"}
    />
  );
}
