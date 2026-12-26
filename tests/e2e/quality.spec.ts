import AxeBuilder from "@axe-core/playwright";
import { expect, openDemo, test } from "./helpers";

const PAGES = ["dashboard", "entries", "budgets", "goals", "recurring", "mentor", "settings", "plan", "plan?tool=loan", "plan?tool=savings", "plan?tool=target", "plan?tool=debts", "plan?tool=retirement", "plan?tool=tax"];

for (const theme of ["light", "dark"] as const) {
  test(`no accessibility violations, ${theme}`, async ({ page, context, baseURL }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await context.addCookies([{ name: "theme", value: theme, url: baseURL! }]);
    const found: string[] = [];
    const scan = async (path: string) => {
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      found.push(...r.violations.map((v) => `${path}: ${v.id} at ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ""}`).slice(0, 3).join(" | ")}`));
    };
    for (const p of ["/", "/login", "/signup"]) { await page.goto(p); await scan(p); }
    await openDemo(page);
    for (const p of PAGES) { await page.goto(`/${p}`); await expect(page.locator("h1")).toBeVisible(); await scan(p); }
    await page.goto("/entries");
    await page.getByRole("button", { name: "Add entry" }).first().click();
    await scan("add entry dialog");
    expect(found).toEqual([]);
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  test("nothing overflows and every page can be reached", async ({ page }) => {
    await page.goto("/");
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await openDemo(page);
    for (const p of PAGES) { await page.goto(`/${p}`); expect(await overflow(), p).toBeLessThanOrEqual(0); }
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("link", { name: "Goals" }).click();
    await expect(page.getByRole("heading", { name: "Goals", exact: true })).toBeVisible();
  });
});

test("security headers are set and scripts need a nonce", async ({ request }) => {
  const r = await request.get("/");
  const h = r.headers();
  expect(h["content-security-policy"]).toMatch(/script-src [^;]*'nonce-/);
  expect(h["content-security-policy"]).not.toMatch(/script-src [^;]*'unsafe-(inline|eval)'/);
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("pages that do not exist say so", async ({ page }) => {
  const r = await page.goto("/nothing-here");
  expect(r!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "There is no page here" })).toBeVisible();
});
