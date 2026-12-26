import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { SESSION_COOKIE, sessionFromToken } from "./auth";

export const currentSession = cache(async () => sessionFromToken((await cookies()).get(SESSION_COOKIE)?.value));
export async function requireSession() {
  const s = await currentSession();
  if (!s) redirect("/login");
  return s;
}
