import { defineConfig, devices } from "@playwright/test";

// Company dashboard, MOCK mode: own dist folder (.next-company-mock) and port 3322 so it never collides with other builds.
const PORT = 3322;
const executablePath = process.env.PW_CHROMIUM || undefined;
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results-company-mock",
  testMatch: /(^|[\\/])company\.spec\.ts$/,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure", ...devices["Desktop Chrome"], launchOptions: { executablePath } },
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    timeout: 600_000,
    reuseExistingServer: true,
    env: { NEXT_PUBLIC_API_MODE: "mock", ALLOW_MOCK_IN_PRODUCTION: "1", SESSION_SECRET: "company-mock-only-secret-0001", NEXT_DIST_DIR: ".next-company-mock" },
  },
});
