import { BookOpen, Briefcase, Car, CircleCheck, Ellipsis, Gift, HandHelping, HeartPulse, House, Landmark, Percent, Plane, Plus, ShieldCheck, ShoppingBag, ShoppingBasket, Sprout, Ticket, TriangleAlert, Utensils, Wallet, Zap, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

const ICONS: Record<string, LucideIcon> = { home: House, basket: ShoppingBasket, food: Utensils, car: Car, bolt: Zap, hands: HandHelping, heart: HeartPulse, book: BookOpen, bank: Landmark, shield: ShieldCheck, bag: ShoppingBag, ticket: Ticket, plane: Plane, gift: Gift, sprout: Sprout, dots: Ellipsis, wallet: Wallet, briefcase: Briefcase, percent: Percent, plus: Plus };
export function CategoryIcon({ name, size = 18 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? Ellipsis;
  return <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-tint text-brand"><Icon size={size} /></span>;
}

export function PageHead({ title, children, note }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div><h1>{title}</h1>{note && <p className="mt-1 max-w-[65ch] text-muted">{note}</p>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}
export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="px-6 py-10 text-center"><h3>{title}</h3><p className="mx-auto mt-2 max-w-[46ch] text-muted">{children}</p>{action && <div className="mt-5 flex justify-center gap-2">{action}</div>}</div>;
}

/** A file download. The path is typed as a string on purpose: this is an API response, not a page. */
export function Download({ path, className, children }: { path: string; className: string; children: ReactNode }) {
  return <a href={`/api/v1/${path}`} className={className}>{children}</a>;
}

const TONES = { good: "bg-good-tint text-good", warn: "bg-warn-tint text-warn", bad: "bg-bad-tint text-bad", plain: "bg-tint text-brand" };
export function Tag({ tone = "plain", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  const Icon = tone === "good" ? CircleCheck : tone === "plain" ? null : TriangleAlert;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium ${TONES[tone]}`}>{Icon && <Icon size={14} aria-hidden />}{children}</span>;
}

/** `mark` is a second position on the track, such as a projection. */
export function Meter({ percent, tone = "plain", label, mark }: { percent: number; tone?: "plain" | "warn" | "bad" | "good"; label: string; mark?: number }) {
  const fill = { plain: "bg-income", good: "bg-good", warn: "bg-marigold", bad: "bg-bad" }[tone];
  const track = { plain: "bg-tint", good: "bg-good-tint", warn: "bg-warn-tint", bad: "bg-bad-tint" }[tone];
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div role="meter" aria-label={label} aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${Math.round(percent)}%`} className={`relative h-2 rounded-full ${track}`}>
      <div className={`animate-rise h-full origin-left rounded-full ${fill}`} style={{ width: `${p}%` }} />
      {mark !== undefined && mark < 100 && mark > p && <span aria-hidden className="absolute -top-0.5 h-3 w-0.5 rounded bg-muted" style={{ left: `${mark}%` }} />}
    </div>
  );
}

export function Logo({ light }: { light?: boolean }) {
  return (
    <span className={`wide inline-flex items-center gap-2.5 whitespace-nowrap text-[17px] font-bold ${light ? "text-white" : ""}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden><rect width="32" height="32" rx="8" fill={light ? "#0f5866" : "#0a4450"} /><path d="M6 23 13 17l5 2.5L26 9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="18" cy="19.5" r="3.4" fill="#f5ad1b" stroke={light ? "#0f5866" : "#0a4450"} strokeWidth="1.6" /></svg>
      AI Money Mentor
    </span>
  );
}
