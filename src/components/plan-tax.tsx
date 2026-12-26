"use client";
import { useState } from "react";
import { compareRegimes, LATEST_TAX_YEAR, TAX_YEARS, type TaxInput } from "@/lib/finance/tax";
import { inr, Note, Result, ToolLayout } from "./plan-kit";
import { MoneyField, Segmented, TextField } from "./ui";

type Money = "grossSalary" | "otherIncome" | "basicSalary" | "hraReceived" | "rentPaid" | "sec80C" | "nps80CCD1B" | "employerNps" | "healthSelf" | "healthParents" | "homeLoanInterest";

export function TaxTool({ income, age: known }: { income: number; age: number | null }) {
  const [year, setYear] = useState(LATEST_TAX_YEAR);
  const [ageText, setAge] = useState(String(known ?? 30));
  const [flags, setFlags] = useState({ metro: false, parentsSenior: false });
  const [m, setM] = useState<Partial<Record<Money, number | null>>>({ grossSalary: income ? Math.round((income * 12) / 1000) * 1000 : 1_200_000 });
  const n = (k: Money) => m[k] ?? 0;
  const field = (k: Money, label: string, hint?: string) => <MoneyField key={k} label={label} hint={hint} value={m[k] ?? null} onChange={(v) => setM((x) => ({ ...x, [k]: v }))} />;
  const age = Math.min(110, Math.max(18, Number(ageText) || 30));
  const input: TaxInput = { year, age, ...flags, grossSalary: n("grossSalary"), otherIncome: n("otherIncome"), basicSalary: n("basicSalary"), hraReceived: n("hraReceived"), rentPaid: n("rentPaid"), sec80C: n("sec80C"), nps80CCD1B: n("nps80CCD1B"), employerNps: n("employerNps"), healthSelf: n("healthSelf"), healthParents: n("healthParents"), homeLoanInterest: n("homeLoanInterest") };
  const r = compareRegimes(input);
  const rows: [string, (x: typeof r.new) => string][] = [["Deductions", (x) => inr(x.totalDeductions)], ["Taxable income", (x) => inr(x.taxableIncome)], ["Tax on slabs", (x) => inr(x.slabTax)], ["Rebate and marginal relief", (x) => (x.rebate ? `−${inr(x.rebate)}` : inr(0))], ["Surcharge", (x) => inr(x.surcharge)], ["Cess (4%)", (x) => inr(x.cess)]];
  return (
    <ToolLayout inputs={<>
      <div><p className="mb-1 font-medium">Financial year</p><Segmented label="Financial year" value={year} options={Object.keys(TAX_YEARS).map((y) => [y, y])} onChange={setYear} /></div>
      {field("grossSalary", "Salary for the year, before tax", income ? "Filled in from your recorded income. Use the figure on your payslip or Form 16." : undefined)}
      {field("otherIncome", "Interest and other income")}
      <TextField label="Age" inputMode="numeric" value={ageText} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
      <details><summary className="py-1 font-medium text-brand">HRA and employer NPS</summary><div className="mt-3 space-y-4">{field("basicSalary", "Basic pay and DA for the year")}{field("hraReceived", "HRA received")}{field("rentPaid", "Rent paid")}<label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 size-5 accent-brand" checked={flags.metro} onChange={(e) => setFlags({ ...flags, metro: e.target.checked })} /><span>I rent in {TAX_YEARS[year].hraMetros.join(", ")}</span></label>{field("employerNps", "Employer NPS contribution", "Only if it is included in the salary above.")}</div></details>
      <details><summary className="py-1 font-medium text-brand">Deductions in the old regime</summary><div className="mt-3 space-y-4">{field("sec80C", "80C: EPF, PPF, ELSS, life insurance")}{field("nps80CCD1B", "Your own NPS, 80CCD(1B)")}{field("healthSelf", "Health insurance, self and family")}{field("healthParents", "Health insurance, parents")}<label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-brand" checked={flags.parentsSenior} onChange={(e) => setFlags({ ...flags, parentsSenior: e.target.checked })} />A parent is 60 or older</label>{field("homeLoanInterest", "Interest on a home loan")}</div></details>
    </>}>
      <Result label={r.better === "same" ? "Both regimes come to" : `Lower with the ${r.better} regime`} value={inr(Math.min(r.new.total, r.old.total))}>
        <p>{r.better === "same" ? "There is no difference between the regimes with these numbers." : <>The other regime costs <strong className="font-semibold">{inr(r.difference)} more</strong>.</>} {r.better === "new" && r.breakEven !== null && <>The old regime only wins if your deductions go above {inr(r.breakEven)}; they are {inr(r.old.totalDeductions)} now.</>}</p>
      </Result>
      <div className="overflow-x-auto"><table className="num w-full text-right">
        <thead><tr className="border-b"><th className="py-2 text-left font-medium text-muted">FY {year}</th><th className="py-2 pl-4 font-semibold">New regime</th><th className="py-2 pl-4 font-semibold">Old regime</th></tr></thead>
        <tbody>{rows.map(([label, get]) => <tr key={label} className="border-b"><th scope="row" className="py-2 text-left font-normal text-muted">{label}</th><td className="pl-4">{get(r.new)}</td><td className="pl-4">{get(r.old)}</td></tr>)}<tr><th scope="row" className="py-3 text-left font-semibold">Tax for the year</th><td className="pl-4 text-lg font-bold">{inr(r.new.total)}</td><td className="pl-4 text-lg font-bold">{inr(r.old.total)}</td></tr></tbody>
      </table></div>
      {r.old.deductions.length > 0 && <details className="mt-3"><summary className="w-fit py-1 font-medium text-brand">Deductions counted</summary><ul className="mt-1 text-muted">{r.old.deductions.map((d) => <li key={d.label} className="num flex justify-between gap-4 py-1"><span>{d.label}</span><span>{inr(d.amount)}</span></li>)}</ul></details>}
      <Note>For resident individuals with salary and interest income. Capital gains, business income and foreign income are taxed differently and are not covered. Check with a chartered accountant or the Income Tax Department’s calculator before filing.</Note>
    </ToolLayout>
  );
}
