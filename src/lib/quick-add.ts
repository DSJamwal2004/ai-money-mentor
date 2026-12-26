import { addDays, addMonths, daysInMonth, isISODate, monthOf, type ISODate } from "./dates";
import { guessKind, type Kind } from "./categories";
import { parseAmount } from "./money";

export interface QuickEntry {
  amount: number; // rupees
  description: string;
  date: ISODate;
  kind: Kind;
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const cut = (s: string, m: RegExpExecArray) => `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`;

function takeDate(text: string, today: ISODate): { date: ISODate; rest: string } {
  let m: RegExpExecArray | null;
  if ((m = /\b(today|yesterday|day before yesterday)\b/i.exec(text.replace(/day before yesterday/i, "day before yesterday")))) {
    const full = /\bday before yesterday\b/i.exec(text);
    if (full) return { date: addDays(today, -2), rest: cut(text, full) };
    return { date: addDays(today, m[1].toLowerCase() === "today" ? 0 : -1), rest: cut(text, m) };
  }
  if ((m = /\b(\d{1,3}) days? ago\b/i.exec(text))) return { date: addDays(today, -Number(m[1])), rest: cut(text, m) };
  if ((m = new RegExp(`\\b(?:on |last )?(${DAYS.join("|")})\\b`, "i").exec(text))) {
    const now = new Date(`${today}T00:00:00Z`).getUTCDay();
    const back = (now - DAYS.indexOf(m[1].toLowerCase()) + 7) % 7 || 7;
    return { date: addDays(today, -back), rest: cut(text, m) };
  }
  if ((m = new RegExp(`\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join("|")})[a-z]*(?:\\s+(\\d{4}))?\\b`, "i").exec(text))) {
    const y = m[3] ? Number(m[3]) : Number(today.slice(0, 4));
    const make = (yy: number) => `${yy}-${String(MONTHS.indexOf(m![2].toLowerCase()) + 1).padStart(2, "0")}-${m![1].padStart(2, "0")}`;
    let d = make(y);
    if (!m[3] && d > today) d = make(y - 1);
    if (isISODate(d)) return { date: d, rest: cut(text, m) };
  }
  if ((m = /\bon (?:the )?(\d{1,2})(?:st|nd|rd|th)\b/i.exec(text))) {
    const day = Number(m[1]);
    let month = monthOf(today);
    if (day > Number(today.slice(8))) month = addMonths(month, -1);
    if (day >= 1 && day <= daysInMonth(month)) return { date: `${month}-${String(day).padStart(2, "0")}`, rest: cut(text, m) };
  }
  return { date: today, rest: text };
}

/** Turns "450 swiggy yesterday" or "got 85k salary on 1 Dec" into a draft entry. Returns null when there is no amount. */
export function parseQuickEntry(input: string, today: ISODate): QuickEntry | null {
  const { date, rest } = takeDate(input.trim(), today);
  const m = /(?:₹|\brs\.?|\binr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l|crores?|cr)?(?![\w.])/i.exec(rest);
  if (!m) return null;
  const amount = parseAmount(`${m[1]}${m[2] ?? ""}`);
  if (!amount || amount <= 0) return null;
  const without = cut(rest, m);
  const incoming = /\b(received|got|earned|credited|salary|refund|cashback|bonus)\b/i.test(without);
  const description = without
    .replace(/\b(i|spent|paid|pay|bought|got|received|earned|credited|for|on|at|to|from|a|an|of|in|as|rupees|rs)\b/gi, " ")
    .replace(/[₹,.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const kind: Kind = incoming ? "income" : guessKind(description);
  const label = description || (kind === "income" ? "Income" : "Expense");
  return { amount, description: label[0].toUpperCase() + label.slice(1), date, kind };
}
