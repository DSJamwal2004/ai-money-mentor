import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { budgets, contributions, debts, goals, profiles, recurring, transactions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { merchantKey, type Kind } from "@/lib/categories";
import { addMonths, daysInMonth, monthOf, monthStart, type ISODate } from "@/lib/dates";
import { createUser } from "./auth";
import { postDue } from "./recurring";

/** Small seeded generator, so every demo tells the same story. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// [category, merchants, times a month, smallest, largest]
const HABITS: [string, string[], number, number, number][] = [
  ["Groceries", ["BigBasket", "Blinkit", "Zepto", "DMart", "Vegetable market"], 9, 280, 1900],
  ["Eating out", ["Swiggy", "Zomato", "Third Wave Coffee", "Sharma Bhojanalaya", "Truffles"], 10, 180, 1250],
  ["Transport and fuel", ["Uber", "Rapido", "Namma Metro", "Indian Oil"], 9, 60, 750],
  ["Shopping", ["Amazon", "Myntra", "Decathlon"], 3, 450, 2900],
  ["Entertainment", ["BookMyShow", "PVR"], 2, 250, 900],
  ["Health", ["Apollo Pharmacy", "PharmEasy"], 1, 220, 1300],
  ["Family and gifts", ["Ferns N Petals", "Gift for family"], 1, 500, 2200],
];
// [category, description, rupees, day of month, kind]
const RULES: [string, string, number, number, Kind][] = [
  ["Salary", "Salary", 92_000, 1, "income"],
  ["Rent and housing", "Rent", 24_000, 3, "expense"],
  ["Household help", "House help", 3_500, 5, "expense"],
  ["Savings and investments", "Monthly SIP", 10_000, 7, "expense"],
  ["Loan payments", "Two-wheeler loan EMI", 4_100, 10, "expense"],
  ["Bills and phone", "Airtel broadband", 1_179, 12, "expense"],
  ["Entertainment", "Netflix", 499, 18, "expense"],
  ["Insurance", "Health insurance premium", 1_450, 21, "expense"],
  ["Bills and phone", "Electricity bill", 1_850, 24, "expense"],
];

/** A private, clearly labelled sample account. It cannot sign in again and is deleted after 24 hours. */
export async function createDemo(today: ISODate) {
  const user = await db.transaction(async (tx) => {
    const { user, cats } = await createUser(tx, { email: `demo-${randomUUID()}@demo.invalid`, name: "Demo", demo: true });
    const id = (name: string) => cats.find((c) => c.name === name)!.id;
    const start = addMonths(monthOf(today), -6);
    const rnd = random(20_260_401);

    await tx.update(profiles).set({ birthYear: Number(today.slice(0, 4)) - 29, dependents: 1, liquidSavingsPaise: 14_500_000, investmentsPaise: 28_000_000, healthCoverPaise: 50_000_000, termCoverPaise: 500_000_000 }).where(eq(profiles.userId, user.id));
    await tx.insert(recurring).values(RULES.map(([cat, description, rupees, day, kind]) => ({ userId: user.id, categoryId: id(cat), kind, description, amountPaise: rupees * 100, frequency: "monthly" as const, startsOn: `${start}-${String(day).padStart(2, "0")}`, method: kind === "income" ? ("bank" as const) : ("upi" as const) })));

    const rows: (typeof transactions.$inferInsert)[] = [];
    const add = (category: string, description: string, rupees: number, date: ISODate, kind: Kind = "expense") => {
      if (date <= today) rows.push({ userId: user.id, categoryId: id(category), kind, amountPaise: rupees * 100, occurredOn: date, description, merchantKey: merchantKey(description), method: rnd() < 0.7 ? "upi" : "card" });
    };
    for (let m = 0; m <= 6; m++) {
      const month = addMonths(start, m);
      const days = daysInMonth(month);
      for (const [category, shops, times, min, max] of HABITS) {
        // Eating out creeps up over the months: the habit the mentor should notice.
        const growth = category === "Eating out" ? 1 + m * 0.07 : 1;
        const n = Math.max(1, Math.round(times * growth + (rnd() - 0.5) * 2));
        for (let i = 0; i < n; i++) {
          const day = Math.min(days, Math.max(1, Math.round(((i + rnd()) / n) * days)));
          add(category, shops[Math.floor(rnd() * shops.length)], Math.round((min + (max - min) * rnd() ** 1.8) / 10) * 10, `${month}-${String(day).padStart(2, "0")}`);
        }
      }
    }
    const last = addMonths(monthOf(today), -1);
    add("Travel", "IndiGo flight to Goa", 11_400, `${addMonths(last, -2)}-14`);
    add("Travel", "Hotel in Panaji", 8_900, `${addMonths(last, -2)}-16`);
    add("Freelance and business", "Freelance design project", 18_000, `${addMonths(last, -1)}-20`, "income");
    add("Shopping", "Croma headphones", 14_990, today.slice(8) >= "06" ? `${monthOf(today)}-05` : `${last}-26`);
    await tx.insert(transactions).values(rows);

    await tx.insert(budgets).values(([["Eating out", 6_500], ["Groceries", 9_000], ["Transport and fuel", 4_000], ["Shopping", 6_000], ["Entertainment", 2_000]] as const).map(([c, r]) => ({ userId: user.id, categoryId: id(c), fromMonth: monthStart(start), limitPaise: r * 100 })));
    const saved = await tx.insert(goals).values([
      { userId: user.id, name: "Emergency fund", kind: "emergency", targetPaise: 24_000_000, targetDate: monthStart(addMonths(monthOf(today), 14)) },
      { userId: user.id, name: "Ladakh trip", kind: "travel", targetPaise: 6_000_000, targetDate: monthStart(addMonths(monthOf(today), 6)) },
    ]).returning();
    const deposits: (typeof contributions.$inferInsert)[] = [{ goalId: saved[0].id, amountPaise: 9_000_000, contributedOn: monthStart(start) }];
    for (let m = 1; m <= 6; m++) {
      const on = `${addMonths(start, m)}-02`;
      if (on > today) continue;
      deposits.push({ goalId: saved[0].id, amountPaise: 900_000, contributedOn: on });
      if (m >= 3) deposits.push({ goalId: saved[1].id, amountPaise: 450_000, contributedOn: on });
    }
    await tx.insert(contributions).values(deposits);
    await tx.insert(debts).values([
      { userId: user.id, name: "Credit card balance", balancePaise: 3_800_000, annualRate: 42, minPaymentPaise: 250_000 },
      { userId: user.id, name: "Two-wheeler loan", balancePaise: 6_200_000, annualRate: 10.5, minPaymentPaise: 410_000 },
    ]);
    return user;
  });
  await postDue(user.id, today);
  return user;
}
