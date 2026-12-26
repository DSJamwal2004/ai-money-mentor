import { z } from "zod";
import { addDays, isISODate, monthOf, today, addMonths } from "./dates";

/** Shared by the API and the forms. All amounts here are rupees. */
const text = (label: string, max: number) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} can have up to ${max} characters`);
const isoDate = z.string().refine(isISODate, "Enter a valid date");
const pastDate = isoDate.refine((d) => d <= today(), "The date cannot be in the future").refine((d) => d >= "2000-01-01", "The date is too far back");
const twoDecimals = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
export const amount = z.number({ error: "Enter an amount" }).positive("Enter an amount above zero").max(1e9, "The amount is too large").refine(twoDecimals, "Use up to two decimals");
const balance = z.number().min(0, "This cannot be negative").max(1e11, "The amount is too large").nullable();
const uuid = z.uuid("Choose an option from the list");
const kind = z.enum(["income", "expense"]);
export const methods = ["upi", "card", "bank", "cash", "other"] as const;

export const password = z.string().min(10, "Use at least 10 characters").max(200, "The password is too long").refine((p) => new Set(p).size >= 5, "Use a less repetitive password");
export const signupSchema = z.object({ name: text("Name", 60), email: z.email("Enter a valid email address").max(200).transform((e) => e.toLowerCase()), password });
export const loginSchema = z.object({ email: z.string().trim().max(200), password: z.string().max(200) });
export const passwordChange = z.object({ current: z.string().max(200), next: password });

export const transactionSchema = z.object({ kind, amount, date: pastDate, description: text("Description", 200), categoryId: uuid, note: z.string().trim().max(500).nullish(), method: z.enum(methods).optional() });
export const importSchema = z.object({ filename: text("File name", 200), skipped: z.number().int().min(0), rows: z.array(transactionSchema).min(1, "Choose at least one row").max(5000) });

export const budgetSchema = z.object({
  categoryId: uuid,
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month").refine((m) => m >= addMonths(monthOf(today()), -12) && m <= addMonths(monthOf(today()), 12), "Choose a month within a year of now"),
  limit: z.number().min(0).max(1e9).refine(twoDecimals, "Use up to two decimals"),
});
export const goalKinds = ["emergency", "purchase", "travel", "education", "home", "other"] as const;
export const goalSchema = z.object({ name: text("Name", 60), kind: z.enum(goalKinds).default("other"), target: amount, targetDate: isoDate.nullish() });
export const contributionSchema = z.object({ amount: z.number().min(-1e9).max(1e9).refine((n) => n !== 0, "Enter an amount").refine(twoDecimals, "Use up to two decimals"), date: pastDate });
export const recurringSchema = z.object({
  kind, amount, description: text("Description", 200), categoryId: uuid, frequency: z.enum(["weekly", "monthly", "quarterly", "yearly"]),
  startsOn: isoDate.refine((d) => d >= addDays(today(), -366) && d <= addDays(today(), 366), "Choose a start date within a year of today"),
  endsOn: isoDate.nullish(), method: z.enum(methods).optional(),
}).refine((r) => !r.endsOn || r.endsOn >= r.startsOn, { path: ["endsOn"], message: "The end date is before the start date" });
export const recurringPatch = z.object({ amount: amount.optional(), description: text("Description", 200).optional(), paused: z.boolean().optional() });
export const debtSchema = z.object({ name: text("Name", 60), balance: amount, annualRate: z.number().min(0).max(100, "Enter a yearly rate up to 100%"), minPayment: amount });
export const categorySchema = z.object({ name: text("Name", 40), kind, group: z.enum(["income", "need", "want", "saving"]) }).refine((c) => (c.kind === "income") === (c.group === "income"), { path: ["group"], message: "Choose a group that matches the type" });
export const categoryPatch = z.object({ name: text("Name", 40).optional(), group: z.enum(["need", "want", "saving"]).optional(), archived: z.boolean().optional() });
export const profileSchema = z.object({
  name: text("Name", 60).optional(),
  birthYear: z.number().int().min(1920).max(2015).nullable().optional(),
  dependents: z.number().int().min(0).max(15).nullable().optional(),
  liquidSavings: balance.optional(), investments: balance.optional(), termCover: balance.optional(), healthCover: balance.optional(),
  emergencyMonths: z.number().int().min(1).max(24).optional(), budgetAlertPercent: z.number().int().min(50).max(100).optional(),
  aiConsent: z.boolean().optional(),
});
export const chatSchema = z.object({ question: text("Question", 1000), conversationId: z.uuid().optional() });
