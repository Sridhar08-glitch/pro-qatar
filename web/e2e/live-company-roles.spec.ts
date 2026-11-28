import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { uiSignIn } from "./company-login";

/**
 * LIVE role checks of the company dashboard (seed_demo accounts, password Demo-Pass-2026!): hr, finance and manager see what their role allows,
 * and screens outside the role show the "no access" state. Run after re-seeding the copy database.
 */
const PASSWORD = "Demo-Pass-2026!";
async function login(page: Page, email: string) {
  await uiSignIn(page, email, PASSWORD, /\/company\//);
}
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).include(".cd").withTags(["wcag2a", "wcag2aa"]).disableRules(["color-contrast"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 2).join(" | ")}`)).toEqual([]);
}
/** Routes outside the role are redirected to the overview by the access middleware; the in-page guard is the second layer. */
const denied = (page: Page) => expect(page).toHaveURL(/\/company\/overview/);

test.describe.serial("live: company roles", () => {
  test("hr manages employees and creates requests, but has no billing", async ({ page }) => {
    await login(page, "layla.demo@example.com");
    await page.goto("/company/employees");
    await expect(page.getByTestId("add-employee")).toBeVisible();
    await page.goto("/company/requests/new");
    await expect(page.getByRole("heading", { name: "New request", level: 1 })).toBeVisible();
    await page.goto("/company/billing");
    await denied(page);
    await page.goto("/company/team");
    await denied(page);
  });

  test("finance sees billing and the wallet, but not employees or the wizard", async ({ page }) => {
    await login(page, "noor.demo@example.com");
    await page.goto("/company/billing");
    await expect(page.getByRole("heading", { name: "Billing", level: 1 })).toBeVisible();
    await expect(page.getByTestId("wallet-balance")).toContainText("QAR");
    await axe(page);
    await page.goto("/company/employees");
    await denied(page);
    await page.goto("/company/requests/new");
    await denied(page);
  });

  test("manager sees team and approvals and the request list", async ({ page }) => {
    await login(page, "tariq.demo@example.com");
    await page.goto("/company/team");
    await expect(page.getByRole("heading", { name: "Team and approvals" })).toBeVisible();
    await page.goto("/company/team/approvals");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/company/requests");
    await expect(page.getByRole("heading", { name: "Requests", level: 1 })).toBeVisible();
    await page.goto("/company/employees");
    await expect(page.getByRole("heading", { name: "Employees", level: 1 })).toBeVisible();
    await expect(page.getByTestId("add-employee")).toHaveCount(0);
  });

  test("an owner of two companies can switch between them", async ({ page }) => {
    await login(page, "multi.demo@example.com");
    const sw = page.getByTestId("company-switcher");
    await expect(sw).toBeVisible();
    const before = await sw.textContent();
    const curName = ((await sw.locator("b").textContent()) ?? "").trim();
    await sw.getByRole("button").click();
    await page.getByRole("menuitem").filter({ hasNotText: curName || "zzzz" }).first().click();
    await expect.poll(async () => (await sw.textContent()) ?? "").not.toBe(before);
    await page.goto("/company/overview");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
