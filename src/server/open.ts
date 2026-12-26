import "server-only";
import { cache } from "react";
import { today } from "@/lib/dates";
import { requireSession } from "./current-user";
import { postDue } from "./recurring";
import { listCategories } from "./transactions";

/** Every signed-in page starts here. Due recurring payments are posted before anything is read. */
export const open = cache(async () => {
  const session = await requireSession();
  const day = today();
  await postDue(session.user.id, day);
  return { user: session.user, userId: session.user.id, today: day };
});
export const pickCategories = cache(async (userId: string) => (await listCategories(userId)).map(({ id, name, kind, group, icon }) => ({ id, name, kind, group, icon })));
export type Cat = Awaited<ReturnType<typeof pickCategories>>[number];
