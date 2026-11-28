import { defineConfig, devices } from "@playwright/test";

// Live-API suite: the app is built with NEXT_PUBLIC_API_MODE=live and talks to the real Django backend (default http://127.0.0.1:8300/api/v1).
// Start the backend first on a COPY database with seed_catalogue and seed_demo --yes (see README "Live mode").
const PORT = 3302;
const executablePath = process.env.PW_CHROMIUM || undefined;
const env = { NEXT_PUBLIC_API_MODE: "live", NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8300/api/v1", NEXT_DIST_DIR: ".next-live", SESSION_SECRET: "live-e2e-only-secret-0001" };

export default defineConfig({
  testDir: "./e2e",
  testMatch: /live\.spec\.ts/,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure", ...devices["Desktop Chrome"], launchOptions: { executablePath } },
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    timeout: 400_000,
    reuseExistingServer: !process.env.CI,
    env,
  },
});
