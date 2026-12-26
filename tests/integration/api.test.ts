import { and, eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import * as account from "@/app/api/v1/account/route";
import * as accountExport from "@/app/api/v1/account/export/route";
import * as demo from "@/app/api/v1/auth/demo/route";
import * as login from "@/app/api/v1/auth/login/route";
import * as logout from "@/app/api/v1/auth/logout/route";
import * as passwordRoute from "@/app/api/v1/auth/password/route";
import * as signup from "@/app/api/v1/auth/signup/route";
import * as budgetsRoute from "@/app/api/v1/budgets/route";
import * as category from "@/app/api/v1/categories/[id]/route";
import * as categoriesRoute from "@/app/api/v1/categories/route";
import * as debt from "@/app/api/v1/debts/[id]/route";
import * as debtsRoute from "@/app/api/v1/debts/route";
import * as deposit from "@/app/api/v1/goals/[id]/contributions/route";
import * as goal from "@/app/api/v1/goals/[id]/route";
import * as goalsRoute from "@/app/api/v1/goals/route";
import * as importOne from "@/app/api/v1/imports/[id]/route";
import * as importsRoute from "@/app/api/v1/imports/route";
import * as preview from "@/app/api/v1/imports/preview/route";
import * as conversation from "@/app/api/v1/mentor/conversations/[id]/route";
import * as profile from "@/app/api/v1/profile/route";
import * as rule from "@/app/api/v1/recurring/[id]/route";
import * as recurringRoute from "@/app/api/v1/recurring/route";
import * as transaction from "@/app/api/v1/transactions/[id]/route";
import * as csvExport from "@/app/api/v1/transactions/export/route";
import * as parse from "@/app/api/v1/transactions/parse/route";
import * as transactionsRoute from "@/app/api/v1/transactions/route";
import { closeDb, db } from "@/db";
import { conversations, sessions, transactions, users } from "@/db/schema";
import { addDays, addMonths, monthOf, today } from "@/lib/dates";
import { budgetStatus, cashFlow, goalList, outlook } from "@/server/analytics";
import { postDue } from "@/server/recurring";
import { Client, newEmail, PASSWORD, signedUp } from "./helpers";

afterAll(closeDb);
const T = today();
const userIdOf = async (email: string) => (await db.select().from(users).where(eq(users.email, email)))[0]?.id;

describe("accounts", () => {
  it("signs up, stores only hashes, signs in and out", async () => {
    const { c, email } = await signedUp();
    const [u] = await db.select().from(users).where(eq(users.email, email));
    expect(u.passwordHash).toMatch(/^\$argon2id\$/);
    const token = c.cookie.split("=")[1];
    const [s] = await db.select().from(sessions).where(eq(sessions.userId, u.id));
    expect(s.tokenHash).not.toContain(token);
    const old = c.cookie;
    expect((await c.call(logout.POST, { method: "POST" })).status).toBe(200);
    c.cookie = old;
    expect((await c.call(transactionsRoute.GET)).status).toBe(401);
    expect((await c.call(login.POST, { body: { email: email.toUpperCase(), password: PASSWORD } })).status).toBe(200);
    expect((await c.call(transactionsRoute.GET)).status).toBe(200);
  });
  it("sets a hardened cookie, Secure on https", async () => {
    const r = await new Client().raw(signup.POST, { body: { name: "A", email: newEmail(), password: PASSWORD }, headers: { "x-forwarded-proto": "https" } });
    expect(r.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Lax;.*Secure/);
  });
  it("rejects duplicates, weak passwords and wrong credentials alike", async () => {
    const { email } = await signedUp();
    const c = new Client();
    expect((await c.call(signup.POST, { body: { name: "B", email: email.toUpperCase(), password: PASSWORD } })).status).toBe(409);
    expect((await c.call(signup.POST, { body: { name: "B", email: newEmail(), password: "aaaaaaaaaaaa" } })).body.error.fields.password).toBeTruthy();
    const wrong = await c.call(login.POST, { body: { email, password: "nope nope nope" } });
    const unknown = await c.call(login.POST, { body: { email: newEmail(), password: "nope nope nope" } });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.body).toEqual(unknown.body);
  });
  it("limits guesses per account even from many addresses", async () => {
    const { email } = await signedUp();
    const codes = [];
    for (let i = 0; i < 9; i++) codes.push((await new Client(`10.9.9.${i}`).call(login.POST, { body: { email, password: "wrong guess" } })).status);
    expect(codes.slice(0, 8)).toEqual(Array(8).fill(401));
    expect(codes[8]).toBe(429);
    const locked = await new Client().call(login.POST, { body: { email, password: PASSWORD } });
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
  });
  it("changing the password ends other sessions", async () => {
    const { c, email } = await signedUp();
    const other = new Client();
    await other.call(login.POST, { body: { email, password: PASSWORD } });
    expect((await c.call(passwordRoute.POST, { body: { current: "wrong", next: "another good phrase" } })).status).toBe(422);
    expect((await c.call(passwordRoute.POST, { body: { current: PASSWORD, next: "another good phrase" } })).status).toBe(200);
    expect((await other.call(transactionsRoute.GET)).status).toBe(401);
    expect((await c.call(transactionsRoute.GET)).status).toBe(200);
  });
  it("deletes everything with the account", async () => {
    const { c, email, cat } = await signedUp();
    const id = await userIdOf(email);
    await c.call(transactionsRoute.POST, { body: { kind: "expense", amount: 10, date: T, description: "Tea", categoryId: cat("Eating out") } });
    await c.call(budgetsRoute.PUT, { method: "PUT", body: { categoryId: cat("Eating out"), month: monthOf(T), limit: 100 } });
    await c.call(recurringRoute.POST, { body: { kind: "expense", amount: 10, description: "Rent", categoryId: cat("Rent and housing"), frequency: "monthly", startsOn: T } });
    expect((await c.call(account.DELETE, { method: "DELETE", body: { password: "wrong" } })).status).toBe(422);
    expect((await c.call(account.DELETE, { method: "DELETE", body: { password: PASSWORD } })).status).toBe(200);
    const tables = await db.execute<{ table_name: string }>(sql`select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id'`);
    expect(tables.rows.length).toBeGreaterThan(8);
    for (const { table_name } of tables.rows) expect((await db.execute(sql`select 1 from ${sql.identifier(table_name)} where user_id = ${id}`)).rows, table_name).toEqual([]);
  });
  it("exports the user's data without secrets", async () => {
    const { c, cat } = await signedUp();
    await c.call(transactionsRoute.POST, { body: { kind: "expense", amount: 10.5, date: T, description: "=cmd()", categoryId: cat("Eating out") } });
    const r = await c.call(accountExport.GET);
    expect(r.body.transactions).toHaveLength(1);
    expect(JSON.stringify(r.body)).not.toMatch(/argon2|passwordHash|tokenHash/);
    expect(await (await c.raw(csvExport.GET)).text()).toContain("'=cmd(),Eating out,expense,10.5");
  });
});

describe("request safety", () => {
  it("rejects other origins, wrong types, bad JSON and large bodies", async () => {
    const { c } = await signedUp();
    const body = { text: "450 swiggy" };
    expect((await c.call(parse.POST, { body, headers: { origin: "https://evil.example" } })).status).toBe(403);
    expect((await c.call(parse.POST, { body, headers: { origin: "null" } })).status).toBe(403);
    expect((await c.call(parse.POST, { body, headers: { "content-type": "text/plain" } })).status).toBe(415);
    expect((await c.call(parse.POST, { body: "{oops" })).status).toBe(400);
    expect((await c.call(parse.POST, { body: { text: "x".repeat(70_000) } })).status).toBe(413);
  });
  it("answers 401 without a session on every protected handler", async () => {
    const c = new Client();
    for (const h of [transactionsRoute.GET, budgetsRoute.GET, goalsRoute.GET, recurringRoute.GET, debtsRoute.GET, categoriesRoute.GET, accountExport.GET, csvExport.GET]) expect((await c.call(h)).status).toBe(401);
  });
  it("treats a malformed id as not found", async () => {
    const { c } = await signedUp();
    expect((await c.call(transaction.DELETE, { method: "DELETE", id: "1 or 1=1" })).status).toBe(404);
  });
});

describe("isolation between users", () => {
  it("another user can neither read, change, delete nor reference a record", async () => {
    const a = await signedUp();
    const b = await signedUp();
    const entry = { kind: "expense", amount: 500, date: T, description: "Private dinner", categoryId: a.cat("Eating out") };
    const tx = (await a.c.call(transactionsRoute.POST, { body: entry })).body.id;
    const g = (await a.c.call(goalsRoute.POST, { body: { name: "Bike", target: 1000 } })).body.id;
    const r = (await a.c.call(recurringRoute.POST, { body: { kind: "expense", amount: 5, description: "Rent", categoryId: a.cat("Rent and housing"), frequency: "monthly", startsOn: addDays(T, 5) } })).body.id;
    const d = (await a.c.call(debtsRoute.POST, { body: { name: "Card", balance: 100, annualRate: 40, minPayment: 10 } })).body.id;
    const [conv] = await db.insert(conversations).values({ userId: (await userIdOf(a.email))!, title: "secret" }).returning();
    const mine = { ...entry, categoryId: b.cat("Eating out") };

    expect((await b.c.call(transactionsRoute.GET)).body.count).toBe(0);
    expect((await b.c.call(transactionsRoute.GET, { query: `?category=${a.cat("Eating out")}` })).body.count).toBe(0);
    const attempts = [
      b.c.call(transaction.PUT, { method: "PUT", id: tx, body: mine }), b.c.call(transaction.DELETE, { method: "DELETE", id: tx }),
      b.c.call(goal.PUT, { method: "PUT", id: g, body: { name: "x", target: 1 } }), b.c.call(goal.DELETE, { method: "DELETE", id: g }), b.c.call(deposit.POST, { id: g, body: { amount: 1, date: T } }),
      b.c.call(rule.PATCH, { method: "PATCH", id: r, body: { amount: 1 } }), b.c.call(rule.DELETE, { method: "DELETE", id: r }),
      b.c.call(debt.PUT, { method: "PUT", id: d, body: { name: "x", balance: 1, annualRate: 1, minPayment: 1 } }), b.c.call(debt.DELETE, { method: "DELETE", id: d }),
      b.c.call(category.PATCH, { method: "PATCH", id: a.cat("Eating out"), body: { name: "x" } }),
      b.c.call(conversation.GET, { id: conv.id }), b.c.call(conversation.DELETE, { method: "DELETE", id: conv.id }),
    ];
    expect((await Promise.all(attempts)).map((x) => x.status)).toEqual(attempts.map(() => 404));
    // Pointing a new record at someone else's category is stopped by the composite foreign key.
    expect((await b.c.call(transactionsRoute.POST, { body: entry })).status).toBe(422);
    expect((await b.c.call(budgetsRoute.PUT, { method: "PUT", body: { categoryId: a.cat("Eating out"), month: monthOf(T), limit: 5 } })).status).toBe(422);
    expect((await a.c.call(transactionsRoute.GET)).body.items[0].description).toBe("Private dinner");
  });
});

describe("transactions", () => {
  it("creates, edits, filters, totals and deletes", async () => {
    const { c, cat } = await signedUp();
    const make = (o: object) => c.call(transactionsRoute.POST, { body: { kind: "expense", amount: 199.99, date: T, description: "Lunch 100%", categoryId: cat("Eating out"), ...o } });
    const id = (await make({})).body.id;
    await make({ amount: 50, description: "Bus", categoryId: cat("Transport and fuel") });
    await make({ kind: "income", amount: 1000, description: "Salary", categoryId: cat("Salary") });
    const all = (await c.call(transactionsRoute.GET)).body;
    expect(all).toMatchObject({ count: 3, income: 100_000, expense: 24_999 });
    expect((await c.call(transactionsRoute.GET, { query: "?q=100%25" })).body.count).toBe(1);
    expect((await c.call(transactionsRoute.GET, { query: "?q=_" })).body.count).toBe(0);
    await c.call(transaction.PUT, { method: "PUT", id, body: { kind: "expense", amount: 250, date: T, description: "Dinner", categoryId: cat("Eating out") } });
    expect((await c.call(transactionsRoute.GET, { query: "?q=dinner" })).body.expense).toBe(25_000);
    expect((await c.call(transaction.DELETE, { method: "DELETE", id })).status).toBe(200);
    expect((await c.call(transaction.DELETE, { method: "DELETE", id })).status).toBe(404);
  });
  it("rejects impossible values and mismatched categories", async () => {
    const { c, cat } = await signedUp();
    const send = async (o: object) => (await c.call(transactionsRoute.POST, { body: { kind: "expense", amount: 10, date: T, description: "x", categoryId: cat("Eating out"), ...o } })).status;
    expect(await Promise.all([{ amount: 0 }, { amount: -5 }, { amount: 1.005 }, { amount: "10" }, { date: "2026-02-30" }, { date: addDays(T, 1) }, { description: " " }, { kind: "income" }].map(send))).toEqual(Array(8).fill(422));
  });
  it("learns the category a user gives a merchant", async () => {
    const { c, cat } = await signedUp();
    expect((await c.call(parse.POST, { body: { text: "300 swiggy" } })).body.category).toBe("Eating out");
    await c.call(transactionsRoute.POST, { body: { kind: "expense", amount: 300, date: T, description: "Swiggy", categoryId: cat("Groceries") } });
    expect((await c.call(parse.POST, { body: { text: "450 swiggy yesterday" } })).body).toMatchObject({ category: "Groceries", amount: 450, date: addDays(T, -1) });
  });
});

describe("CSV import", () => {
  it("previews, spots duplicates by count, imports and undoes", async () => {
    const { c, cat } = await signedUp();
    const d = addDays(T, -10);
    await c.call(transactionsRoute.POST, { body: { kind: "expense", amount: 40, date: d, description: "Metro", categoryId: cat("Transport and fuel") } });
    const text = `Date,Narration,Debit,Credit\n${d},Metro,40,\n${d},Metro,40,\n${d},"UPI-ZEPTO, order",512.50,\nbad row 9,Oops,1,\n`;
    const p = (await c.call(preview.POST, { body: { text } })).body;
    expect(p.rows.map((r: { duplicate: boolean }) => r.duplicate)).toEqual([true, false, false]);
    expect(p.rows[2].categoryId).toBe(cat("Groceries"));
    expect(p.errorCount).toBe(1);
    const rows = p.rows.filter((r: { duplicate: boolean }) => !r.duplicate);
    const done = await c.call(importsRoute.POST, { body: { filename: "nov.csv", skipped: 1, rows } });
    expect(done.body.imported).toBe(2);
    expect((await c.call(transactionsRoute.GET)).body).toMatchObject({ count: 3, expense: 59_250 });
    await c.call(importOne.DELETE, { method: "DELETE", id: done.body.id });
    expect((await c.call(transactionsRoute.GET)).body.count).toBe(1);
  });
  it("saves nothing when one row is invalid", async () => {
    const { c, cat } = await signedUp();
    const other = await signedUp();
    const row = (categoryId: string) => ({ kind: "expense", amount: 5, date: T, description: "x", categoryId });
    expect((await c.call(importsRoute.POST, { body: { filename: "a.csv", skipped: 0, rows: [row(cat("Groceries")), row(other.cat("Groceries"))] } })).status).toBe(422);
    expect((await c.call(transactionsRoute.GET)).body.count).toBe(0);
  });
});

describe("recurring payments", () => {
  it("posts what is due once, even from parallel requests", async () => {
    const { c, email, cat } = await signedUp();
    const startsOn = `${addMonths(monthOf(T), -2)}-01`;
    const r = await c.call(recurringRoute.POST, { body: { kind: "expense", amount: 20_000, description: "Rent", categoryId: cat("Rent and housing"), frequency: "monthly", startsOn } });
    expect(r.body.posted).toBe(3);
    const id = (await userIdOf(email))!;
    const nextMonth = `${addMonths(monthOf(T), 1)}-02`;
    await Promise.all(Array.from({ length: 5 }, () => postDue(id, nextMonth)));
    expect((await db.select().from(transactions).where(eq(transactions.userId, id))).length).toBe(4);
  });
  it("does not bring back a deleted entry, and skips the gap after a pause", async () => {
    const { c, email, cat } = await signedUp();
    const id = (await userIdOf(email))!;
    const { body } = await c.call(recurringRoute.POST, { body: { kind: "expense", amount: 99, description: "Music", categoryId: cat("Entertainment"), frequency: "weekly", startsOn: addDays(T, -14) } });
    const first = (await c.call(transactionsRoute.GET)).body.items[0].id;
    await c.call(transaction.DELETE, { method: "DELETE", id: first });
    await postDue(id, T);
    expect((await c.call(transactionsRoute.GET)).body.count).toBe(2);
    await c.call(rule.PATCH, { method: "PATCH", id: body.id, body: { paused: true } });
    await postDue(id, addDays(T, 30));
    expect((await c.call(transactionsRoute.GET)).body.count).toBe(2);
    await c.call(rule.PATCH, { method: "PATCH", id: body.id, body: { paused: false, amount: 149 } });
    const [item] = (await c.call(recurringRoute.GET)).body.items;
    expect(item).toMatchObject({ next: addDays(T, 7), amountPaise: 14_900 });
  });
});

describe("budgets and goals", () => {
  it("a new limit applies from its month and leaves the past alone", async () => {
    const { c, email, cat } = await signedUp();
    const id = (await userIdOf(email))!;
    const now = monthOf(T);
    const put = (month: string, limit: number) => c.call(budgetsRoute.PUT, { method: "PUT", body: { categoryId: cat("Groceries"), month, limit } });
    await put(addMonths(now, -2), 5000);
    await put(now, 8000);
    const limit = async (m: string) => (await budgetStatus(id, m, T))[0]?.limit;
    expect(await Promise.all([addMonths(now, -3), addMonths(now, -1), now, addMonths(now, 1)].map(limit))).toEqual([undefined, 500_000, 800_000, 800_000]);
    await put(now, 0);
    expect(await limit(now)).toBeUndefined();
    expect(await limit(addMonths(now, -1))).toBe(500_000);
  });
  it("tracks a goal and refuses to overdraw it", async () => {
    const { c, email } = await signedUp();
    const g = (await c.call(goalsRoute.POST, { body: { name: "Trip", target: 12_000, targetDate: `${addMonths(monthOf(T), 6)}-01` } })).body.id;
    await c.call(deposit.POST, { id: g, body: { amount: 3000, date: T } });
    expect((await c.call(deposit.POST, { id: g, body: { amount: -3001, date: T } })).status).toBe(422);
    const both = await Promise.all([1, 2].map(() => c.call(deposit.POST, { id: g, body: { amount: -2000, date: T } })));
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);
    expect((await goalList((await userIdOf(email))!, T))[0]).toMatchObject({ saved: 100_000, remaining: 1_100_000 });
  });
});

describe("analytics", () => {
  it("keeps savings out of spending and works out what is left", async () => {
    const { c, email, cat } = await signedUp();
    const id = (await userIdOf(email))!;
    const date = "2026-06-10";
    const add = (kind: string, amount: number, category: string, d = date) => c.call(transactionsRoute.POST, { body: { kind, amount, date: d, description: category, categoryId: cat(category) } });
    await add("income", 100_000, "Salary", "2026-06-01");
    await add("expense", 30_000, "Rent and housing", "2026-06-03");
    await add("expense", 10_000, "Savings and investments", "2026-06-05");
    await add("expense", 5_000, "Eating out");
    const o = await outlook(id, "2026-06-11");
    expect(o).toMatchObject({ income: 10_000_000, spent: 3_500_000, saved: 1_000_000, left: 5_500_000, daysLeft: 20, perDay: 275_000, incomeBasis: "recorded" });
    expect(o.line[9].spent).toBe(3_500_000);
    expect(o.line[11].spent).toBeNull();
    expect((await cashFlow(id, 2, "2026-06"))[0]).toMatchObject({ month: "2026-05", income: 0, spending: 0 });
    // Next month nothing is recorded yet, so the average stands in and is labelled.
    expect(await outlook(id, "2026-07-02")).toMatchObject({ income: 10_000_000, incomeBasis: "average" });
  });
});

describe("demo account", () => {
  it("is private, labelled, complete and cannot be signed in to", async () => {
    const [a, b] = [new Client(), new Client()];
    expect((await a.call(demo.POST, { method: "POST" })).status).toBe(201);
    await b.call(demo.POST, { method: "POST" });
    const list = (await a.call(transactionsRoute.GET)).body;
    expect(list.count).toBeGreaterThan(150);
    const other = (await b.call(transactionsRoute.GET)).body;
    expect(other.items[0].id).not.toBe(list.items[0].id);
    expect((await a.call(goalsRoute.GET)).body.items).toHaveLength(2);
    const [u] = await db.select().from(users).where(and(sql`${users.demoExpiresAt} is not null`)).limit(1);
    expect(u.passwordHash).toBeNull();
    expect((await new Client().call(login.POST, { body: { email: u.email, password: "decoy-password" } })).status).toBe(401);
    expect((await a.call(profile.PATCH, { method: "PATCH", body: { aiConsent: true, liquidSavings: null } })).status).toBe(200);
  });
});
