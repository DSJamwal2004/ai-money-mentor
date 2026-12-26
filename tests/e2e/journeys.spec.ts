import { addDays, monthOf, today } from "../../src/lib/dates";
import { expect, nav, openDemo, PASSWORD, quickAdd, signUp, test } from "./helpers";

test("sign up, record money, correct a mistake, sign out and back in", async ({ page }) => {
  const email = await signUp(page);
  await quickAdd(page, "salary 60000");
  await expect(page.getByRole("region", { name: "This month" })).toContainText("₹60,000");
  await quickAdd(page, "1.2k swiggy");
  const hero = page.getByRole("region", { name: "This month" });
  await expect(hero).toContainText("₹58,800");
  await expect(page.getByRole("region", { name: "Where it went" })).toContainText("Eating out");

  await nav(page, "Entries");
  await page.getByRole("button", { name: "Edit Swiggy" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit entry" });
  await dialog.getByLabel("Amount").fill("1,500");
  await dialog.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByText("2 entries: ₹1,500 out, ₹60,000 in")).toBeVisible();
  await page.getByRole("button", { name: "Delete Swiggy" }).click();
  await expect(page.getByText("1 entry: ₹0 out, ₹60,000 in")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("2 entries: ₹1,500 out, ₹60,000 in")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page.getByRole("heading", { name: "Know what’s left before you spend it." })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("The email or password is not right.");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("region", { name: "This month" })).toContainText("₹58,500");
});

test("forms explain what is missing", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Add entry" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  await dialog.getByRole("button", { name: "Add entry" }).click();
  await expect(dialog.getByText("Enter an amount above zero")).toBeVisible();
  await expect(dialog.getByLabel("Description")).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("import a statement, skip duplicates, undo", async ({ page }) => {
  await signUp(page);
  const d = (n: number) => addDays(today(), -n).split("-").reverse().join("/");
  const csv = `Date,Narration,Withdrawal Amt.,Deposit Amt.\n${d(3)},UPI-SWIGGY LIMITED-swiggy@ybl,540.00,\n${d(2)},ACME SALARY,,"50,000.00"\nnot a date,Broken row,5,\n`;
  const file = { name: "statement.csv", mimeType: "text/csv", buffer: Buffer.from(csv) };
  await page.goto("/entries?import=1");
  const dialog = page.getByRole("dialog", { name: "Import a statement" });
  await dialog.locator("input[type=file]").setInputFiles(file);
  await expect(dialog.getByText("2 of 2 rows")).toBeVisible();
  await expect(dialog.getByText("1 row could not be read")).toBeVisible();
  await expect(dialog.getByLabel(/Category for UPI-SWIGGY/).locator("option:checked")).toHaveText("Eating out");
  await dialog.getByRole("button", { name: "Import 2 entries" }).click();
  await expect(page.getByText("2 entries: ₹540 out, ₹50,000 in")).toBeVisible();

  await page.getByRole("button", { name: "Import", exact: true }).click();
  await dialog.locator("input[type=file]").setInputFiles(file);
  await expect(dialog.getByText("0 of 2 rows")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Import 0/ })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("No entries yet")).toBeVisible();
});

test("budgets, goals and recurring payments", async ({ page }) => {
  await signUp(page);
  await quickAdd(page, "3200 myntra");
  await nav(page, "Budgets");
  await page.getByRole("button", { name: "Set a budget" }).first().click();
  await page.getByLabel("Category").selectOption({ label: "Shopping" });
  await page.getByLabel("Monthly limit").fill("3000");
  await page.getByRole("button", { name: "Save budget" }).click();
  await expect(page.getByRole("region", { name: "Budgets" })).toContainText("₹200 over ₹3,000");
  await nav(page, "Overview");
  await expect(page.getByRole("region", { name: "Worth a look" })).toContainText("Shopping is ₹200 over budget");

  await nav(page, "Goals");
  await page.getByRole("button", { name: "New goal" }).first().click();
  await page.getByLabel("Name").fill("Laptop");
  await page.getByLabel("Amount").fill("80k");
  await page.getByRole("button", { name: "Create goal" }).click();
  await page.getByRole("button", { name: "Record money" }).click();
  await page.getByLabel("Amount").fill("20,000");
  await page.getByRole("button", { name: "Add to goal" }).click();
  await expect(page.getByRole("meter", { name: "Laptop progress" })).toHaveAttribute("aria-valuetext", "25%");
  await page.getByRole("button", { name: "Record money" }).click();
  await page.getByRole("button", { name: "Take out" }).click();
  await page.getByLabel("Amount").fill("20001");
  await page.getByRole("button", { name: "Take out" }).last().click();
  await expect(page.getByText("This goal holds ₹20,000. You cannot take out more.")).toBeVisible();
  await page.keyboard.press("Escape");

  await nav(page, "Recurring");
  await page.getByRole("button", { name: "Add recurring" }).first().click();
  await page.getByLabel("Description").fill("Rent");
  await page.getByLabel("Amount").fill("15000");
  await page.getByLabel("Category").selectOption({ label: "Rent and housing" });
  await page.getByRole("dialog").getByRole("button", { name: "Add recurring" }).click();
  await expect(page.getByRole("region", { name: "Recurring payments" })).toContainText("₹15,000");
  await nav(page, "Entries");
  await expect(page.getByText("2 entries: ₹18,200 out")).toBeVisible(); // today's rent was recorded
});

test("the mentor answers from records, follows up, and changes nothing until asked", async ({ page }) => {
  await openDemo(page);
  await nav(page, "Mentor");
  const ask = async (q: string) => { await page.getByLabel("Your question").fill(q); await page.getByLabel("Your question").press("Enter"); };
  const answers = page.getByRole("article");
  await ask("How much did I spend on groceries last month?");
  await expect(answers.nth(0)).toContainText(/You spent ₹[\d,]+ on groceries/);
  const said = /₹([\d,]+)/.exec((await answers.nth(0).textContent())!)![1];
  await expect(answers.nth(0)).toContainText("Figures match your records");
  await ask("and shopping?");
  await expect(answers.nth(1)).toContainText(/on shopping/);
  await ask("Suggest a budget for travel of 4000");
  await expect(answers.nth(2)).toContainText("Travel budget: ₹4,000 a month");
  await nav(page, "Budgets");
  await expect(page.getByRole("region", { name: "Budgets" })).not.toContainText("Travel");

  await nav(page, "Mentor");
  await page.getByRole("button", { name: "History" }).click();
  await page.getByRole("button", { name: "How much did I spend on groceries last month?", exact: true }).click();
  await page.getByRole("button", { name: "Set this budget" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await nav(page, "Budgets");
  await expect(page.getByRole("region", { name: "Budgets" })).toContainText("of ₹4,000");

  // The same figure as the entries list, reached by a different path.
  const month = monthOf(addDays(`${monthOf(today())}-01`, -1));
  const last = addDays(`${monthOf(today())}-01`, -1);
  await page.goto(`/entries?q=&from=${month}-01&to=${last}`);
  await page.getByLabel("Category").selectOption({ label: "Groceries" });
  await expect(page.getByText(new RegExp(`entries: ₹${said} out`))).toBeVisible();
});

test("planning tools", async ({ page }) => {
  await signUp(page);
  await page.goto("/plan?tool=loan");
  await expect(page.getByText("₹26,035")).toBeVisible(); // 30 lakh, 8.5%, 20 years
  await page.getByLabel("Extra payment a month (optional)").fill("5000");
  await expect(page.getByText(/sooner/)).toBeVisible();
  await page.getByRole("link", { name: "Income tax" }).click();
  await page.getByLabel("Salary for the year, before tax").fill("12.76 lakh");
  await expect(page.getByText("₹1,040").first()).toBeVisible(); // marginal relief just above the rebate limit
  await page.getByRole("link", { name: "Debt payoff" }).click();
  await page.getByRole("button", { name: "Add debt" }).click();
  await page.getByLabel("Name").fill("Card");
  await page.getByLabel("Amount owed").fill("50000");
  await page.getByLabel("Yearly interest rate (%)").fill("36");
  await page.getByLabel("Payment a month").fill("1400");
  await page.getByRole("dialog").getByRole("button", { name: "Add debt" }).click();
  await expect(page.getByText("These payments do not cover the interest")).toBeVisible();
  await page.getByLabel("Extra payment a month").fill("3600");
  await expect(page.getByText("1 year 1 month", { exact: true })).toBeVisible(); // 50,000 at 3% a month, 5,000 a month
});

test("theme, export and account deletion", async ({ page }) => {
  const email = await signUp(page);
  await quickAdd(page, "99 chai");
  await nav(page, "Settings");
  await page.getByRole("button", { name: "Dark" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download everything (JSON)" }).click()]);
  const chunks: Buffer[] = [];
  for await (const c of await download.createReadStream()) chunks.push(c as Buffer);
  const text = Buffer.concat(chunks).toString();
  expect(text).toContain("Chai");
  expect(text).not.toMatch(/argon2|tokenHash|token_hash/);

  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByLabel("Your password").fill("wrong password");
  await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByText("The password is not right")).toBeVisible();
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  const login = await page.request.post("/api/v1/auth/login", { data: { email, password: PASSWORD }, headers: { origin: new URL(page.url()).origin } });
  expect(login.status()).toBe(401);
});

test("one person cannot reach another person's records", async ({ page, browser, baseURL }) => {
  await signUp(page);
  await quickAdd(page, "450 swiggy");
  const id = (await (await page.request.get("/api/v1/transactions")).json()).items[0].id;
  const other = await (await browser.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": `other-${id}` } })).newPage();
  await signUp(other, "Ravi");
  const headers = { origin: baseURL! };
  expect((await other.request.delete(`/api/v1/transactions/${id}`, { headers })).status()).toBe(404);
  expect((await (await other.request.get("/api/v1/transactions")).json()).items).toEqual([]);
  expect((await page.request.get("/api/v1/transactions").then((r) => r.json())).items).toHaveLength(1);
  // A request sent from another site is refused even with a valid cookie.
  expect((await page.request.delete(`/api/v1/transactions/${id}`, { headers: { origin: "https://evil.example" } })).status()).toBe(403);
  await other.context().close();
});
