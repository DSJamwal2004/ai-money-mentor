import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { open, pickCategories } from "@/server/open";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, userId } = await open();
  return <Shell user={{ name: user.name, demo: user.demo }} categories={await pickCategories(userId)}>{children}</Shell>;
}
