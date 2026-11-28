import { defineConfig, devices } from "@playwright/test";

// Live-API suite of the PUBLIC WEBSITE: the app is built with NEXT_PUBLIC_API_MODE=live and talks to the real Django backend on a COPY database
// (port 8311: see .livedb-site/start.ps1 or README "Live mode"). Own dist folder (.next-site) and port (3311) so builds never collide.
const PORT = 3311;
const executablePath = process.env.PW_CHROMIUM || undefined;
export const env = {
  NEXT_PUBLIC_API_MODE: "live",
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8311/api/v1",
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${PORT}`,
  NEXT_DIST_DIR: ".next-site",
  SESSION_SECRET: "live-site-e2e-only-secret-0001",
};

export default defineConfig({
  testDir: "./e2e",
  testMatch: /live-site\.spec\.ts/,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure", ...devices["Desktop Chrome"], launchOptions: { executablePath } },
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/services`,
    timeout: 900_000,
    reuseExistingServer: true,
    env,
  },
});
