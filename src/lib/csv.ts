import { isISODate, type ISODate } from "./dates";
import { parseAmount } from "./money";
import type { Kind } from "./categories";

export const MAX_CSV_BYTES = 1_000_000;
export const MAX_CSV_ROWS = 5_000;

/** RFC 4180 parser: quoted fields, doubled quotes, embedded newlines, comma / semicolon / tab delimiters. */
export function parseCSV(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const head = src.slice(0, 2000);
  const delimiter = [",", "\t", ";"].map((d) => [d, head.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field.trim() === "") { quoted = true; field = ""; }
    else if (c === delimiter) { row.push(field.trim()); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = []; field = "";
    } else field += c;
  }
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export interface ColumnMap {
  date: number;
  description: number;
  amount?: number;
  debit?: number;
  credit?: number;
  type?: number; // a CR/DR column
}
export interface ImportRow {
  line: number;
  date: ISODate;
  description: string;
  amount: number; // rupees, always positive
  kind: Kind;
}
export interface ImportResult {
  rows: ImportRow[];
  errors: { line: number; reason: string }[];
  dateFormat: "dmy" | "mdy" | "ymd";
}

const COLUMNS: [keyof ColumnMap, RegExp][] = [
  ["date", /^(txn|tran(saction)?|value|posting|post)?\.?\s*date$|^date/i],
  ["description", /narration|description|particulars|details|remarks|merchant|payee/i],
  ["debit", /withdrawal|debit|paid out|money out/i],
  ["credit", /deposit|credit|paid in|money in/i],
  ["type", /^(type|cr\s*\/\s*dr|dr\s*\/\s*cr|kind)$/i],
  ["amount", /amount|^value$|^inr$/i],
];

/** Bank statements put account details above the table, so the header is searched for rather than assumed. */
export function detectColumns(rows: string[][]): { header: number; map: ColumnMap } | null {
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const map: Partial<ColumnMap> = {};
    rows[r].forEach((cell, i) => {
      for (const [key, re] of COLUMNS) {
        if (map[key] === undefined && re.test(cell.trim())) { map[key] = i; return; }
      }
    });
    if (map.date !== undefined && map.description !== undefined && (map.amount !== undefined || map.debit !== undefined || map.credit !== undefined))
      return { header: r, map: map as ColumnMap };
  }
  return null;
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const pad = (s: string | number) => String(s).padStart(2, "0");

export function parseDate(raw: string, format: "dmy" | "mdy" | "ymd"): ISODate | null {
  const s = raw.trim().replace(/[ T]\d{1,2}:\d{2}.*$/, "");
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  let out: string | null = null;
  if (m) out = `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  else if ((m = /^(\d{1,2})[-/ .]([a-z]{3})[a-z]*[-/ .,]+(\d{2,4})$/i.exec(s))) {
    const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1;
    out = mo ? `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${pad(mo)}-${pad(m[1])}` : null;
  } else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s))) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    out = format === "mdy" ? `${y}-${pad(m[1])}-${pad(m[2])}` : `${y}-${pad(m[2])}-${pad(m[1])}`;
  }
  return out && isISODate(out) ? out : null;
}

/** Day-first unless the file itself proves otherwise. */
function detectDateFormat(values: string[]): "dmy" | "mdy" | "ymd" {
  let second = 0;
  for (const v of values) {
    if (/^\d{4}[-/.]/.test(v)) return "ymd";
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]/.exec(v);
    if (m && Number(m[1]) > 12) return "dmy";
    if (m) second = Math.max(second, Number(m[2]));
  }
  return second > 12 ? "mdy" : "dmy";
}

export function readStatement(text: string, today: ISODate): ImportResult | { error: string } {
  const rows = parseCSV(text);
  const found = detectColumns(rows);
  if (!found) return { error: "No table found. The file needs a date column, a description column, and either an amount or debit and credit columns." };
  const { header, map } = found;
  const body = rows.slice(header + 1);
  if (body.length > MAX_CSV_ROWS) return { error: `This file has ${body.length.toLocaleString("en-IN")} rows. The limit is ${MAX_CSV_ROWS.toLocaleString("en-IN")}; split it by date.` };
  const dateFormat = detectDateFormat(body.map((r) => r[map.date] ?? ""));
  const out: ImportResult = { rows: [], errors: [], dateFormat };
  body.forEach((r, i) => {
    const line = header + 2 + i;
    const rawDate = r[map.date] ?? "";
    const num = (c?: number) => (c === undefined || !r[c] ? null : parseAmount(r[c]));
    const debit = num(map.debit);
    const credit = num(map.credit);
    const amount = num(map.amount);
    if (!rawDate && debit === null && credit === null && amount === null) return; // spacer or continuation line
    const date = parseDate(rawDate, dateFormat);
    // Footers such as "Closing balance" have no date. Any other row with money in it is reported, never dropped quietly.
    const footer = /\b(total|balance|summary|generated|statement)\b/i.test(r.join(" ")) && !/\d/.test(rawDate);
    if (!date) { if (!footer && (/\d/.test(rawDate) || debit || credit || amount)) out.errors.push({ line, reason: rawDate ? `Date not recognised: ${rawDate.slice(0, 30)}` : "No date" }); return; }
    if (date > today) { out.errors.push({ line, reason: "Date is in the future" }); return; }
    let signed: number | null = null;
    if (debit) signed = -Math.abs(debit);
    else if (credit) signed = Math.abs(credit);
    else if (amount) {
      const type = map.type !== undefined ? (r[map.type] ?? "").toLowerCase() : /cr\.?$/i.test(r[map.amount!]) ? "cr" : "";
      if (/^(cr|credit|income|c$)/.test(type)) signed = Math.abs(amount);
      else if (/^(dr|debit|expense|d$)/.test(type)) signed = -Math.abs(amount);
      else signed = amount;
    }
    if (!signed) { out.errors.push({ line, reason: "No amount" }); return; }
    if (Math.abs(signed) > 1e9) { out.errors.push({ line, reason: "Amount is too large" }); return; }
    out.rows.push({ line, date, description: (r[map.description] || "No description").replace(/\s+/g, " ").slice(0, 200), amount: Math.abs(signed), kind: signed < 0 ? "expense" : "income" });
  });
  // A single unsigned amount column with no negatives is a spending list, not all income.
  const unsigned = map.amount !== undefined && map.debit === undefined && map.credit === undefined && map.type === undefined;
  if (unsigned && out.rows.length && out.rows.every((r) => r.kind === "income") && !body.some((r) => /cr\.?$/i.test(r[map.amount!] ?? "")))
    out.rows.forEach((r) => (r.kind = "expense"));
  return out;
}

/** Quotes fields and neutralises values a spreadsheet would run as a formula. */
export function toCSV(rows: (string | number | null)[][]): string {
  return rows
    .map((r) =>
      r.map((v) => {
        let s = v === null ? "" : String(v);
        if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      }).join(","),
    )
    .join("\r\n");
}
