import { describe, expect, it } from "vitest";
import { calculate } from "@/lib/ai/calculate";
import { checkFigures, collectFacts, extractFigures } from "@/lib/ai/grounding";
import { guessCategoryName, merchantKey } from "@/lib/categories";
import { parseCSV, parseDate, readStatement, toCSV } from "@/lib/csv";
import { addMonths, financialYear, isISODate, monthsUntil, occurrence, today } from "@/lib/dates";
import { formatCompact, formatINR, parseAmount, toPaise } from "@/lib/money";
import { parseQuickEntry } from "@/lib/quick-add";

describe("money", () => {
  it.each([[12_345_600, "₹1,23,456"], [12_345_650, "₹1,23,456.50"], [-50_000, "−₹500"], [0, "₹0"]])("formats %d paise as %s", (p, s) => expect(formatINR(p)).toBe(s));
  it("shortens to lakh and crore", () => { expect(formatCompact(42_000_000)).toBe("₹4.2 L"); expect(formatCompact(1_350_000_000)).toBe("₹1.35 Cr"); expect(formatCompact(1_250_000)).toBe("₹12.5K"); });
  it.each([["1,23,456.50", 123456.5], ["₹ 450", 450], ["2.5L", 250_000], ["1.2 cr", 12_000_000], ["15k", 15_000], ["(500.00)", -500], ["-20", -20], ["1,000.00 Cr", 1000], ["250.00 DR", 250], ["abc", null], ["", null]])("reads %s", (s, n) => expect(parseAmount(s)).toBe(n));
});

describe("dates", () => {
  it("uses India time for today", () => expect(today(new Date("2026-03-31T20:00:00Z"))).toBe("2026-04-01"));
  it("rejects impossible dates", () => { expect(isISODate("2026-02-30")).toBe(false); expect(isISODate("2028-02-29")).toBe(true); });
  it("moves across years", () => { expect(addMonths("2026-01", -1)).toBe("2025-12"); expect(addMonths("2026-11", 14)).toBe("2028-01"); });
  it("keeps the 31st after a short month", () => expect([0, 1, 2].map((n) => occurrence("2026-01-31", "monthly", n))).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]));
  it("counts deposits before a date", () => { expect(monthsUntil("2026-01-10", "2026-04-10")).toBe(3); expect(monthsUntil("2026-01-10", "2026-04-15")).toBe(4); expect(monthsUntil("2026-05-01", "2026-04-15")).toBe(0); });
  it("starts the financial year in April", () => { expect(financialYear("2026-03-31")).toBe("2025-26"); expect(financialYear("2026-04-01")).toBe("2026-27"); });
});

describe("quick add", () => {
  const T = "2026-12-16"; // a Wednesday
  it.each([
    ["450 swiggy yesterday", { amount: 450, description: "Swiggy", date: "2026-12-15", kind: "expense" }],
    ["spent ₹1,250 on groceries", { amount: 1250, description: "Groceries", date: T, kind: "expense" }],
    ["got 85k salary on 1 Dec", { amount: 85000, description: "Salary", date: "2026-12-01", kind: "income" }],
    ["paid rent 24000 on 3rd", { amount: 24000, description: "Rent", date: "2026-12-03", kind: "expense" }],
    ["uber 230 on monday", { amount: 230, description: "Uber", date: "2026-12-14", kind: "expense" }],
    ["1.5 lakh bonus received", { amount: 150000, description: "Bonus", date: T, kind: "income" }],
    ["200 chai 3 days ago", { amount: 200, description: "Chai", date: "2026-12-13", kind: "expense" }],
    ["500 gift 20 dec", { amount: 500, description: "Gift", date: "2025-12-20", kind: "expense" }],
    ["99 metro day before yesterday", { amount: 99, description: "Metro", date: "2026-12-14", kind: "expense" }],
  ])("%s", (s, want) => expect(parseQuickEntry(s, T)).toEqual(want));
  it("needs an amount", () => expect(parseQuickEntry("lunch with team", T)).toBeNull());
});

describe("categories", () => {
  it("prefers the longest match", () => { expect(guessCategoryName("Paid rent", "expense")).toBe("Rent and housing"); expect(guessCategoryName("rent received", "income")).toBe("Other income"); expect(guessCategoryName("Bajaj Finance EMI", "expense")).toBe("Loan payments"); });
  it("matches whole words only", () => expect(guessCategoryName("Parental control app", "expense")).toBe("Other spending"));
  it("reduces a bank narration to the merchant", () => { expect(merchantKey("UPI-SWIGGY LIMITED-swiggy@ybl-HDFC0001-12345")).toContain("swiggy"); expect(merchantKey("UPI/SWIGGY")).toBe(merchantKey("Swiggy")); });
});

describe("CSV", () => {
  it("reads quotes, doubled quotes and embedded newlines", () => expect(parseCSV('a,b\r\n"x, ""y""","line1\nline2"\n')).toEqual([["a", "b"], ['x, "y"', "line1\nline2"]]));
  it("finds the table below account details, with debit and credit columns", () => {
    const r = readStatement(`Account No,XXXX1234\nStatement for,Nov 2026\n\nDate,Narration,Chq No,Withdrawal Amt.,Deposit Amt.,Closing Balance\n05/11/26,UPI-SWIGGY,0,"1,450.00",,50000\n30/11/26,SALARY CREDIT,0,,"92,000.00",142000\n,Closing balance,,,,142000\n`, "2026-12-01");
    expect(r).toMatchObject({ errors: [], dateFormat: "dmy", rows: [{ date: "2026-11-05", amount: 1450, kind: "expense" }, { date: "2026-11-30", amount: 92000, kind: "income" }] });
  });
  it("understands signed amounts, CR/DR columns and unsigned spending lists", () => {
    const kinds = (csv: string) => { const r = readStatement(csv, "2026-12-01"); return "rows" in r ? r.rows.map((x) => x.kind) : r; };
    expect(kinds("Date,Description,Amount\n2026-11-01,A,-50\n2026-11-02,B,70")).toEqual(["expense", "income"]);
    expect(kinds("Date,Description,Amount,Type\n2026-11-01,A,50,DR\n2026-11-02,B,70,CR")).toEqual(["expense", "income"]);
    expect(kinds("Date,Description,Amount\n2026-11-01,A,50\n2026-11-02,B,70")).toEqual(["expense", "expense"]);
  });
  it("reads month-first dates only when the file proves it", () => {
    const first = (d: string) => { const r = readStatement(`Date,Description,Amount\n${d},A,5\n`, "2026-12-31"); return "rows" in r ? r.rows[0]?.date : null; };
    expect(first("03/04/2026")).toBe("2026-04-03");
    expect(first("03/25/2026")).toBe("2026-03-25");
    expect(parseDate("5-Nov-26", "dmy")).toBe("2026-11-05");
  });
  it("reports bad rows instead of dropping them", () => expect(readStatement("Date,Description,Amount\n31/02/2026,A,5\n01/01/2030,B,5\n01/02/2026,C,\n", "2026-12-01")).toMatchObject({ rows: [], errors: [{ line: 2 }, { line: 3 }, { line: 4 }] }));
  it("explains a file without a table", () => expect(readStatement("hello\nworld", "2026-12-01")).toHaveProperty("error"));
  it("neutralises spreadsheet formulas on export", () => expect(toCSV([["=HYPERLINK(1)", -5, 'a"b']])).toBe(`'=HYPERLINK(1),-5,"a""b"`));
});

describe("figure check", () => {
  const facts = collectFacts({ spent: 81_640, rate: 12.5, nested: [{ v: 250_000 }], note: "about 30% to 45%", date: "2026-11-05" });
  it("accepts exact, rounded and lakh forms", () => expect(checkFigures("You spent ₹81,640, about ₹82,000, or ₹2.5 lakh and 12.5%, 13%, 45%.", facts).unverified).toEqual([]));
  it("catches invented amounts and percentages", () => expect(checkFigures("You spent ₹91,640 and saved 17%.", facts).unverified).toEqual(["₹91,640", "17%"]));
  it("does not let rounding hide a wrong figure", () => expect(checkFigures("About ₹90,000", facts).unverified).toEqual(["₹90,000"]));
  it("does not treat parts of a date as evidence", () => expect(checkFigures("₹2,026", facts).unverified).toEqual(["₹2,026"]));
  it("reads several notations", () => expect(extractFigures("Rs. 500, ₹1.2 cr, 300 rupees, 8 per cent").map((f) => f.value)).toEqual([500, 12_000_000, 300, 8]));
});

describe("calculator", () => {
  it.each([["2+3*4", 14], ["(2+3)*4", 20], ["₹1,000 - 250.5", 749.5], ["-5+10", 5], ["200*15%", 30], ["10/4", 2.5]])("%s", (e, v) => expect(calculate(e)).toBe(v));
  it.each(["2+", "process.exit()", "1/0", "", "2 2 +", "alert(1)"])("rejects %s", (e) => expect(() => calculate(e)).toThrow());
});

describe("rows without a readable date", () => {
  it("reports rows that carry money and ignores totals", () => {
    const r = readStatement("Date,Description,Debit,Credit\n01/04/2026,Shop,100,\nnot a date,Broken,5,\n,Orphan,7,\n,Closing balance,,900\nGenerated on request,,,\n", "2026-12-01");
    if ("error" in r) throw new Error(r.error);
    expect(r.rows).toHaveLength(1);
    expect(r.errors.map((e) => e.line)).toEqual([3, 4]);
  });
});

describe("rupees to paise", () => {
  // 1.15 × 100 is 114.99999999999999 in floating point.
  it.each([[1.15, 115], [0.29, 29], [1234.56, 123456], [-4.35, -435]])("₹%d is %d paise", (rupees, paise) => expect(toPaise(rupees)).toBe(paise));
});
