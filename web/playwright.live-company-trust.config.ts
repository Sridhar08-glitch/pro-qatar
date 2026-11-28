import { defineConfig, devices } from "@playwright/test";

// Company trust live suite (e-signature, reminders, trend, dismiss): runs against the already running company dev/prod server (3312) and backend (8312). No webServer is started here.
const executablePath = process.env.PW_CHROMIUM || undefined;
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results-company-trust",
  testMatch: /live-company-trust\.spec\.ts/,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.COMPANY_URL || "http://127.0.0.1:3312", trace: "retain-on-failure", ...devices["Desktop Chrome"], launchOptions: { executablePath } },
});
