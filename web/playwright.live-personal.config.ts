import { defineConfig, devices } from "@playwright/test";

// Live suite of the individual app: the app is built into its own dist folder (.next-personal) with NEXT_PUBLIC_API_MODE=live and talks to the real
// Django backend on 8313 (a COPY database: see .livedb-personal/start.ps1; seed_catalogue + seed_demo --yes).
const PORT = 3313;
const executablePath = process.env.PW_CHROMIUM || undefined;
const env = { NEXT_PUBLIC_API_MODE: "live", NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8313/api/v1", NEXT_DIST_DIR: ".next-personal", SESSION_SECRET: "live-personal-e2e-only-secret-0001" };

export default defineConfig({
  testDir: "./e2e",
  testMatch: /live-personal\.spec\.ts/,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure", ...devices["Desktop Chrome"], launchOptions: { executablePath } },
  webServer: {
    command: `npx next build --no-lint && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    timeout: 600_000,
    reuseExistingServer: true,
    env,
  },
});
