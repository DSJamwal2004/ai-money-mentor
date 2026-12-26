import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/bits";
import { currentSession } from "@/server/current-user";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const session = await currentSession();
  if (session && !session.user.demo) redirect("/dashboard");
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-6">
      <Link href="/" className="w-fit"><Logo /></Link>
      <main className="flex flex-1 flex-col justify-center py-10">{children}</main>
    </div>
  );
}
