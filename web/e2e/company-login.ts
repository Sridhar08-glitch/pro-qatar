import { expect, type Page } from "@playwright/test";

/**
 * Login helpers for the live company specs. The backend throttles sign-in (20 per minute per address), and a whole live suite signs in more often than that,
 * so a 429 answer is waited out and retried instead of failing the test. A real failure (wrong password, 401) is not retried.
 */
export async function uiSignIn(page: Page, identifier: string, password: string, landing: RegExp) {
  await page.goto("/login");
  await page.getByLabel(/E-mail or mobile number/).fill(identifier);
  await page.getByLabel("Password").fill(password);
  for (let i = 0; i < 6; i++) {
    const [res] = await Promise.all([
      page.waitForResponse((r) => /auth\/login/.test(r.url()) && r.request().method() === "POST"),
      page.getByRole("button", { name: "Sign in" }).click(),
    ]);
    if (res.status() !== 429) break;
    await page.waitForTimeout(20_000);
  }
  await page.waitForURL(landing, { timeout: 120_000 });
}

export async function apiSignIn(page: Page, identifier: string, password: string) {
  for (let i = 0; i < 6; i++) {
    const res = await page.context().request.post("/api/auth/login", { data: { identifier, password } });
    if (res.status() !== 429) {
      expect(res.ok()).toBe(true);
      return;
    }
    await page.waitForTimeout(20_000);
  }
  expect(false, "sign-in stayed throttled").toBe(true);
}
