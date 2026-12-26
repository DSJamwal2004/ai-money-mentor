import { randomUUID } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";

/** Each test gets its own client address, so rate limits stay on but tests do not share them. Console errors fail a test. */
export const test = base.extend<{ problems: string[] }>({
   
  extraHTTPHeaders: async ({}, provide) => { await provide({ "x-forwarded-for": `test-${randomUUID()}` }); },
  problems: [async ({ page }, provide) => {
    const list: string[] = [];
    page.on("pageerror", (e) => list.push(`page error: ${e.message}`));
    // The browser logs every 4xx response. Tests cause those on purpose; script, CSP and hydration errors are the point here.
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) list.push(m.text()); });
    await provide(list);
    expect(list).toEqual([]);
  }, { auto: true }],
});
export { expect };

export const PASSWORD = "correct horse battery";
export async function signUp(page: Page, name = "Asha") {
  const email = `e2e-${randomUUID()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: `Welcome, ${name}` })).toBeVisible();
  return email;
}
export async function openDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open the demo" }).first().click();
  await page.waitForURL("**/dashboard");
}
export async function quickAdd(page: Page, text: string) {
  await page.getByRole("button", { name: "Add entry" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  await dialog.getByLabel("Type it the way you would say it").fill(text);
  await dialog.getByRole("button", { name: "Fill in" }).click();
  await expect(dialog.getByLabel("Description")).not.toHaveValue("");
  await dialog.getByRole("button", { name: "Add entry" }).click();
  await expect(dialog).toBeHidden();
}
export const nav = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).first().click();
