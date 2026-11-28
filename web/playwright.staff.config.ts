import { defineConfig, devices } from "@playwright/test";

// Mock-API e2e of the staff console (own dist folder and port; never touches another app's build).
const PORT = 3314;
const executablePath = process.env.PW_CHROMIUM || undefined;

export default defineConfig({
  testDir: "./e2e",
  testMatch: /(^|[\\/])staff\.spec\.ts$/,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure", ...devices["Desktop Chrome"], launchOptions: { executablePath } },
  webServer: {
    command: `npx next build --no-lint && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    timeout: 600_000,
    reuseExistingServer: true,
    env: { NEXT_PUBLIC_API_MODE: "mock", ALLOW_MOCK_IN_PRODUCTION: "1", NEXT_DIST_DIR: ".next-staff-mock", SESSION_SECRET: "staff-mock-e2e-only-secret-0001" },
  },
});
