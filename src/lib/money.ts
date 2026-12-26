/** Money is stored and passed around as integer paise. Rupees appear only at the edges (forms, display, AI tools). */

export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const toRupees = (paise: number) => paise / 100;

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,23,456, with paise only when they are not zero. */
export function formatINR(paise: number, opts: { sign?: boolean; paise?: boolean } = {}) {
  const abs = Math.abs(paise);
  const showPaise = opts.paise ?? abs % 100 !== 0;
  const body = showPaise ? exact.format(abs / 100) : whole.format(Math.round(abs / 100));
  const isZero = showPaise ? abs === 0 : Math.round(abs / 100) === 0;
  const sign = isZero ? "" : paise < 0 ? "−" : opts.sign ? "+" : "";
  return `${sign}₹${body}`;
}

/** Rounded to the rupee, for headings and charts. */
export const formatWhole = (paise: number, sign = false) => formatINR(Math.round(paise / 100) * 100, { sign });

/** ₹4.2 L, ₹1.35 Cr, ₹12.5K. For axes and tight spaces. */
export function formatCompact(paise: number) {
  const r = Math.abs(paise) / 100;
  const sign = paise < 0 ? "−" : "";
  const f = (n: number, d: number) => Number(n.toFixed(d)).toString();
  if (r >= 1e7) return `${sign}₹${f(r / 1e7, 2)} Cr`;
  if (r >= 1e5) return `${sign}₹${f(r / 1e5, 2)} L`;
  if (r >= 1e3) return `${sign}₹${f(r / 1e3, 1)}K`;
  return `${sign}₹${f(r, 0)}`;
}

/** Reads "1,23,456.50", "₹ 450", "2.5L", "1.2 cr", "15k", "(500.00)". Returns rupees or null. */
export function parseAmount(input: string): number | null {
  let s = input.trim().toLowerCase().replace(/₹|rs\.?|inr/g, "").replace(/[,\s]/g, "");
  let sign = 1;
  if (/^\(.*\)$/.test(s)) [s, sign] = [s.slice(1, -1), -1];
  if (/^[-−]/.test(s)) [s, sign] = [s.slice(1), -1];
  s = s.replace(/^\+/, "").replace(/(cr|dr)\.?$/, (m) => (/^dr/.test(m) || /\d\.\d{2}cr/.test(s) ? "" : m));
  const m = /^(\d+(?:\.\d+)?|\.\d+)(k|l|lakhs?|lacs?|cr|crores?)?$/.exec(s);
  if (!m) return null;
  const unit = m[2] ?? "";
  const mult = unit === "k" ? 1e3 : unit.startsWith("l") ? 1e5 : unit.startsWith("cr") ? 1e7 : 1;
  const value = Number(m[1]) * mult * sign;
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}
