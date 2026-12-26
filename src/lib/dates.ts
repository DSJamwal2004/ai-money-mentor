/** Calendar dates are plain YYYY-MM-DD strings, so they never shift across time zones. "Today" is India time. */

export type ISODate = string;
export type Month = string; // YYYY-MM

const TZ = "Asia/Kolkata";
const pad = (n: number) => String(n).padStart(2, "0");
const utc = (d: ISODate) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const today = (now = new Date()): ISODate => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
export const monthOf = (d: ISODate): Month => d.slice(0, 7);
export const dayOf = (d: ISODate) => Number(d.slice(8, 10));

export function isISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = utc(s);
  return !Number.isNaN(d.getTime()) && iso(d) === s;
}

export const daysInMonth = (m: Month) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
};
export const monthStart = (m: Month): ISODate => `${m}-01`;
export const monthEnd = (m: Month): ISODate => `${m}-${pad(daysInMonth(m))}`;

export function addMonths(m: Month, n: number): Month {
  const [y, mo] = m.split("-").map(Number);
  const idx = y * 12 + (mo - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((((idx % 12) + 12) % 12) + 1)}`;
}
export function addDays(d: ISODate, n: number): ISODate {
  const x = utc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return iso(x);
}
export const daysBetween = (a: ISODate, b: ISODate) => Math.round((utc(b).getTime() - utc(a).getTime()) / 864e5);

/** Months from a to b, rounded up: how many monthly deposits fit before the date. */
export function monthsUntil(a: ISODate, b: ISODate) {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.max(0, (by - ay) * 12 + (bm - am) + (bd > ad ? 1 : 0));
}

/** The nth occurrence counted from an anchor. Day 31 falls back to the last day of shorter months without drifting. */
export function occurrence(anchor: ISODate, freq: Frequency, n: number): ISODate {
  if (freq === "weekly") return addDays(anchor, 7 * n);
  const step = freq === "monthly" ? 1 : freq === "quarterly" ? 3 : 12;
  const m = addMonths(monthOf(anchor), step * n);
  return `${m}-${pad(Math.min(dayOf(anchor), daysInMonth(m)))}`;
}
export type Frequency = "weekly" | "monthly" | "quarterly" | "yearly";
export const PER_MONTH: Record<Frequency, number> = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...o });
const F = {
  long: fmt({ day: "numeric", month: "short", year: "numeric" }),
  short: fmt({ day: "numeric", month: "short" }),
  month: fmt({ month: "long", year: "numeric" }),
  monthShort: fmt({ month: "short" }),
  weekday: fmt({ weekday: "long", day: "numeric", month: "long" }),
};
export const formatDate = (d: ISODate) => F.long.format(utc(d));
export const formatDay = (d: ISODate) => F.short.format(utc(d));
export const formatWeekday = (d: ISODate) => F.weekday.format(utc(d));
export const formatMonth = (m: Month) => F.month.format(utc(monthStart(m)));
export const formatMonthShort = (m: Month) => F.monthShort.format(utc(monthStart(m)));

/** Indian financial year, e.g. 2026-27 for dates from 1 April 2026 to 31 March 2027. */
export function financialYear(d: ISODate) {
  const [y, m] = d.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${pad((start + 1) % 100)}`;
}
