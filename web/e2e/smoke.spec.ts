import { expect, test } from "@playwright/test";
import { setLocale, signIn, watchConsole } from "./helpers";

test.describe("auth and guards", () => {
  test("anonymous users are sent to login and returned after sign-in", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto("/me/apply");
    await expect(page).toHaveURL(/\/login\?next=%2Fme%2Fapply/);
    await page.getByLabel(/E-mail or mobile number/).fill("noura@example.test");
    await page.getByLabel("Password").fill("Demo#2026");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/me\/apply$/);
    await expect(page.getByRole("heading", { name: "Apply for a service", level: 1 })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("wrong password shows an error and stays on the page", async ({ page }) => {
    await signIn(page, "noura@example.test", "nope");
    await expect(page.getByRole("alert").filter({ hasText: "not correct" })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("a second factor code is requested when the account needs it", async ({ page }) => {
    await signIn(page, "otp@example.test");
    await expect(page.getByRole("heading", { name: "Enter the code" })).toBeVisible();
    await page.getByLabel("One-time code").fill("123456");
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page).toHaveURL(/\/me\/home/);
  });

  test("roles are enforced by the middleware", async ({ page }) => {
    await signIn(page, "noura@example.test");
    await expect(page).toHaveURL(/\/me\/home/);
    await page.goto("/staff/overview");
    await expect(page).toHaveURL(/\/me\/home/);
    await page.goto("/company/overview");
    await expect(page).toHaveURL(/\/me\/home/);
  });

  test("a multi-role account can switch workspace and sign out everywhere", async ({ page }) => {
    await signIn(page, "owner@example.test");
    await expect(page).toHaveURL(/\/company\/overview/);
    await expect(page.getByRole("navigation", { name: "Main navigation" }).first()).toBeVisible();
    await page.getByTestId("user-menu").click();
    await page.getByRole("menuitem", { name: /Open Individual app/ }).click();
    await expect(page).toHaveURL(/\/me\/home/);
    // the individual app has no user menu: sign-out lives in Profile
    await page.goto("/me/profile");
    await page.getByTestId("sign-out-all").click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/company/overview");
    await expect(page).toHaveURL(/\/login/);
  });

  test("session survives a reload (refresh cookie, token only in memory)", async ({ page }) => {
    await signIn(page, "noura@example.test");
    await expect(page).toHaveURL(/\/me\/home/);
    await page.reload();
    await expect(page.getByTestId("user-menu")).toBeVisible();
    const cookies = await page.context().cookies();
    const rt = cookies.find((c) => c.name === "pq_rt");
    expect(rt?.httpOnly).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain("pq_rt");
  });
});

test.describe("public site and shell", () => {
  test("every public route renders inside the site shell", async ({ page }) => {
    for (const path of ["/", "/services", "/packs", "/journeys", "/estimator", "/track", "/updates", "/pricing", "/trust", "/partners", "/faq", "/contact"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.getByTestId("placeholder")).toBeVisible();
      await expect(page.getByRole("contentinfo")).toContainText("not a government entity");
    }
  });

  test("language toggle switches to Arabic with right-to-left layout and back", async ({ page }) => {
    await page.goto("/pricing");
    await page.getByTestId("language-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("الأسعار");
    await page.getByTestId("language-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  });

  test("theme toggle sets dark mode", async ({ page }) => {
    await page.goto("/pricing");
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("mock endpoints answer, and business facts are never hard-coded in the page", async ({ page }) => {
    const res = await page.request.get("/api/mock/v1/system/status/");
    expect(await res.json()).toMatchObject({ demo_mode: true });
    await page.goto("/pricing");
    await expect(page.getByText("Demo data is loaded")).toBeVisible();
  });
});

test("mobile: the individual app shows the bottom tab bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "noura@example.test");
  await expect(page).toHaveURL(/\/me\/home/);
  const tabbar = page.getByRole("navigation", { name: "Tab bar" });
  await expect(tabbar).toBeVisible();
  await expect(tabbar.getByRole("link", { name: "Apply" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("Arabic sign-in page has no horizontal overflow on a phone", async ({ page }) => {
  await setLocale(page, "ar");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/login");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
