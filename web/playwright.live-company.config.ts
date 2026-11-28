import { defineConfig, devices } from "@playwright/test";

// Company owner journey, LIVE: runs against the company web server (3312, dist .next-company) and the company backend (8312) loaded with seed_demo.
// Set COMPANY_BUILD=1 to let Playwright build and start the production server itself (stop any dev server on 3312 first).
const executablePath = process.env.PW_CHROMIUM || undefined;
const env = { NEXT_PUBLIC_API_MODE: "live", NEXT_PUBLIC_API_URL: "http://127.0.0.1:8312/api/v1", NEXT_DIST_DIR: ".next-company", SESSION_SECRET: "company-e2e-only-secret-0001" };
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results-company",
  testMatch: /live-company(-roles)?\.spec\.ts/,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.COMPANY_URL || "http://127.0.0.1:3312", trace: "retain-on-failure", ...devices["Desktop Chrome"], launchOptions: { executablePath } },
  webServer: process.env.COMPANY_BUILD
    ? { command: "npx next build && npx next start -p 3312", url: "http://127.0.0.1:3312/login", timeout: 600_000, reuseExistingServer: false, env }
    : undefined,
});
