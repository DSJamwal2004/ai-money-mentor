"use client";
import { Calculator, LayoutDashboard, List, LogOut, MessageCircle, MoreHorizontal, PiggyBank, Plus, Repeat, Settings, Target } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api-client";
import type { Cat } from "@/server/open";
import { Logo } from "./bits";
import { EntryProvider, useAddEntry } from "./entry-form";
import { buttonClass } from "./button-class";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/entries", label: "Entries", icon: List },
  { href: "/budgets", label: "Budgets", icon: PiggyBank },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/recurring", label: "Recurring", icon: Repeat },
  { href: "/plan", label: "Plan", icon: Calculator },
  { href: "/mentor", label: "Mentor", icon: MessageCircle },
  { href: "/settings", label: "Settings", icon: Settings },
];
const MOBILE = ["/dashboard", "/entries", "/mentor", "/budgets"];

async function signOut() {
  await api("auth/logout", "POST").catch(() => {});
  window.location.assign("/");
}

export function Shell({ user, categories, children }: { user: { name: string; demo: boolean }; categories: Cat[]; children: ReactNode }) {
  return <EntryProvider categories={categories}><Frame user={user}>{children}</Frame></EntryProvider>;
}

function Frame({ user, children }: { user: { name: string; demo: boolean }; children: ReactNode }) {
  const path = usePathname();
  const add = useAddEntry();
  const [more, setMore] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setMore(false); }
  useEffect(() => {
    if (!more) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !sheet.current?.contains(e.target as Node)) setMore(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [more]);
  const at = (href: string) => (path.startsWith(href) ? ("page" as const) : undefined);

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[232px_minmax(0,1fr)]">
      <a href="#main" className="sr-only z-50 rounded-lg bg-ink p-3 text-page focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh flex-col px-4 py-6 lg:flex">
        <Link href="/dashboard" className="px-2"><Logo /></Link>
        <button type="button" onClick={add} className={buttonClass("primary", "mt-7")}><Plus size={18} aria-hidden />Add entry</button>
        <nav aria-label="Main" className="mt-6 flex-1">
          <ul className="space-y-0.5">
            {NAV.map(({ href, label, icon: Icon }) => (
              <li key={href}><Link href={href} aria-current={at(href)} className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 font-medium text-muted transition-colors hover:text-ink aria-[current=page]:bg-surface aria-[current=page]:text-ink aria-[current=page]:ring-1 aria-[current=page]:ring-line"><Icon size={19} aria-hidden />{label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center justify-between border-t px-2 pt-4"><span className="truncate font-medium">{user.name}</span><button type="button" onClick={signOut} className="inline-flex min-h-11 items-center gap-1.5 text-muted hover:text-ink"><LogOut size={17} aria-hidden />Sign out</button></div>
      </aside>

      <div className="min-w-0">
        <header className="flex items-center justify-between px-4 pt-4 lg:hidden"><Link href="/dashboard"><Logo /></Link><button type="button" onClick={add} aria-label="Add entry" className={buttonClass("primary", "!px-3")}><Plus size={20} aria-hidden /></button></header>
        {user.demo && (
          <p className="mx-4 mt-4 rounded-[10px] bg-warn-tint px-4 py-2.5 text-warn sm:mx-6 lg:mx-8">
            <strong className="font-semibold">Demo with made-up data.</strong> Only you can see it, and it is deleted within 24 hours. <Link href="/signup" className="font-semibold underline underline-offset-4">Create an account</Link> to use your own.
          </p>
        )}
        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-28 pt-6 outline-none sm:px-6 lg:px-8 lg:pb-14 lg:pt-8">{children}</main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div ref={sheet}>
          {more && (
            <div className="animate-fade absolute inset-x-3 bottom-full mb-2 grid grid-cols-2 gap-1 rounded-2xl border bg-surface p-2 shadow-xl">
              {NAV.filter((n) => !MOBILE.includes(n.href)).map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={at(href)} className="flex min-h-12 items-center gap-3 rounded-[10px] px-3 font-medium aria-[current=page]:bg-tint"><Icon size={19} aria-hidden />{label}</Link>)}
              <button type="button" onClick={signOut} className="col-span-2 flex min-h-12 items-center gap-3 rounded-[10px] px-3 font-medium text-muted"><LogOut size={19} aria-hidden />Sign out</button>
            </div>
          )}
          <ul className="grid grid-cols-5">
            {MOBILE.map((href) => { const { label, icon: Icon } = NAV.find((n) => n.href === href)!; return <li key={href}><Link href={href} aria-current={at(href)} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[13px] font-medium text-muted aria-[current=page]:text-brand"><Icon size={21} aria-hidden />{label}</Link></li>; })}
            <li><button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[13px] font-medium text-muted"><MoreHorizontal size={21} aria-hidden />More</button></li>
          </ul>
        </div>
      </nav>
    </div>
  );
}
