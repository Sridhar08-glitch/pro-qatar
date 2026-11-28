import { defineConfig, devices } from "@playwright/test";

const PORT = 3301;
// Uses the Chromium that is already installed locally when PW_CHROMIUM is set (no download needed).
const executablePath = process.env.PW_CHROMIUM || undefined;

export default defineConfig({
  testDir: "./e2e",
  testIgnore: /live(-\w+)?\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure", ...devices["Desktop Chrome"], launchOptions: { executablePath } },
  webServer: {
    // Production build served with the mock API explicitly allowed (never the default).
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    env: { NEXT_PUBLIC_API_MODE: "mock", ALLOW_MOCK_IN_PRODUCTION: "1", SESSION_SECRET: "e2e-only-secret-value-0001" },
  },
});
