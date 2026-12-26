import type { Metadata } from "next";
import { GoalsView } from "@/components/goals-view";
import { averages, getProfile, goalList } from "@/server/analytics";
import { open } from "@/server/open";

export const metadata: Metadata = { title: "Goals" };

export default async function Goals() {
  const { userId, today } = await open();
  const [goals, avg, profile] = await Promise.all([goalList(userId, today), averages(userId, today), getProfile(userId)]);
  const essentials = avg.essentials || avg.spending;
  return <GoalsView goals={goals} today={today} emergency={{ months: profile.emergencyMonths, essentials, target: essentials * profile.emergencyMonths }} />;
}
