import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { recurring, transactions } from "@/db/schema";
import { averages, health, outlook } from "@/server/analytics";
import { createUser } from "@/server/auth";
import { createDemo } from "@/server/demo";
import { insights } from "@/server/insights";
import { postDue } from "@/server/recurring";

describe("left to spend", () => {
  it("is income minus spending, money set aside, and everything still due", async () => {
    const { user, cats } = await db.transaction((tx) => createUser(tx, { email: `left-${Date.now()}@example.com`, name: "L", passwordHash: "x" }));
    const id = (n: string) => cats.find((c) => c.name === n)!.id;
    const rule = (category: string, description: string, amountPaise: number, startsOn: string, kind: "income" | "expense" = "expense") => ({ userId: user.id, categoryId: id(category), kind, description, amountPaise, frequency: "monthly" as const, startsOn });
    await db.insert(recurring).values([rule("Salary", "Salary", 5_000_000, "2026-06-01", "income"), rule("Rent and housing", "Rent", 1_500_000, "2026-06-20"), rule("Savings and investments", "SIP", 500_000, "2026-06-25")]);
    await db.insert(transactions).values({ userId: user.id, categoryId: id("Groceries"), kind: "expense", amountPaise: 200_000, occurredOn: "2026-06-05", description: "Shop", merchantKey: "shop" });
    await postDue(user.id, "2026-06-11");
    // 50,000 − 2,000 spent − 15,000 rent due − 5,000 SIP due = 28,000, over the 20 days from the 11th to the 30th.
    expect(await outlook(user.id, "2026-06-11")).toMatchObject({ income: 5_000_000, spent: 200_000, billsDue: 1_500_000, savingDue: 500_000, left: 2_800_000, daysLeft: 20, perDay: 140_000 });
    // Once the rent is posted it moves from due to spent, and what is left does not change.
    await postDue(user.id, "2026-06-20");
    expect(await outlook(user.id, "2026-06-20")).toMatchObject({ spent: 1_700_000, billsDue: 0, left: 2_800_000 });
  });
  it.each(["2026-01-01", "2026-02-28", "2028-02-29", "2026-05-31"])("the demo adds up on %s", async (day) => {
    const user = await createDemo(day);
    const [o, a, h, i] = [await outlook(user.id, day), await averages(user.id, day), await health(user.id, day), await insights(user.id, day)];
    expect(o.left).toBe(o.income - o.spent - o.saved - o.billsDue - o.savingDue);
    expect(o.line).toHaveLength(o.days);
    expect(a.months).toBe(3);
    expect(h.overall).toBeGreaterThan(0);
    expect(JSON.stringify({ o, a, h, i })).not.toMatch(/NaN|Infinity/);
  });
});
