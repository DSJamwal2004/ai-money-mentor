import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3210);
const database = process.env.E2E_DATABASE_URL ?? "postgres://amm:amm@localhost:5432/amm_e2e";

/** Runs against the production build: `npm run build` first. Uses its own database and no language model. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  timeout: 40_000,
  expect: { timeout: 8_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${port}`, locale: "en-IN", timezoneId: "Asia/Kolkata", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `node scripts/migrate.mjs && node node_modules/next/dist/bin/next start -p ${port}`,
    url: `http://localhost:${port}/api/v1/health`,
    env: { DATABASE_URL: database, DATABASE_URL_UNPOOLED: "", AI_PROVIDER: "none" },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
