import type { Metadata } from "next";
import { MentorView } from "@/components/mentor-view";
import { STARTERS } from "@/server/ai/built-in";
import { engineFor, listConversations } from "@/server/ai/mentor";
import { open } from "@/server/open";

export const metadata: Metadata = { title: "Mentor" };

export default async function Mentor({ searchParams }: { searchParams: Promise<{ ask?: string | string[] }> }) {
  const { userId } = await open();
  const { ask } = await searchParams;
  const [history, engine] = await Promise.all([listConversations(userId), engineFor(userId)]);
  return <MentorView history={history.map((h) => ({ id: h.id, title: h.title }))} starters={STARTERS} engine={{ available: engine.available, consented: engine.consented }} ask={typeof ask === "string" ? ask.slice(0, 1000) : undefined} />;
}
