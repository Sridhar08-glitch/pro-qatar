import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { uiSignIn } from "./company-login";
import { watchConsole } from "./helpers";

/**
 * LIVE suite for the company people screens (employees, employee detail, services journey) against the real backend seeded with seed_demo.
 * Owner demo login: hamad.demo@example.com (local only). Run against the company server (3312) and backend (8312).
 */
const PASSWORD = "Demo-Pass-2026!";
const OWNER = "hamad.demo@example.com";

async function login(page: Page) {
  await uiSignIn(page, OWNER, PASSWORD, /\/company\/overview/);
}
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).include(".cd").withTags(["wcag2a", "wcag2aa"]).disableRules(["color-contrast"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 2).join(" | ")}`)).toEqual([]);
}

const unique = `E2E Person ${Date.now().toString().slice(-6)}`;

test.describe.serial("live: company people", () => {
  test("employee list shows real data, filters, search and the drawer", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/company/employees");
    await expect(page.getByRole("heading", { name: "Employees", level: 1 })).toBeVisible();
    await expect(page.getByTestId("employees-table")).toBeVisible();
    await expect(page.getByText("Ahmed Ibrahim")).toBeVisible();
    await axe(page);
    // expiry filter queries the API (within 30 days)
    await page.getByRole("button", { name: /Within 30 days/ }).click();
    await expect(page.getByRole("button", { name: /Within 30 days/ })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /^All/ }).click();
    // search
    await page.getByRole("searchbox", { name: "Search employees" }).fill("Ahmed");
    await expect(page.getByText("Ahmed Ibrahim")).toBeVisible();
    await expect(page.getByTestId("employees-table").getByRole("row")).toHaveCount(2);
    // drawer
    await page.getByRole("button", { name: /Ahmed Ibrahim/ }).first().click();
    await expect(page.getByRole("dialog")).toContainText("Lifecycle");
    await expect(page.getByRole("dialog")).toContainText("Documents");
    await page.keyboard.press("Escape");
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("add an employee manually, then open the detail page and create a self-service link", async ({ page }) => {
    await login(page);
    await page.goto("/company/employees");
    await page.getByTestId("add-employee").click();
    const dlg = page.getByRole("dialog");
    await dlg.getByRole("button", { name: "Add employee" }).click();
    await expect(dlg.getByText("Enter the full name")).toBeVisible();
    await dlg.getByLabel("Full name").fill(unique);
    await dlg.getByLabel("QID number (11 digits)").fill("123");
    await dlg.getByRole("button", { name: "Add employee" }).click();
    await expect(dlg.getByText("The QID must be 11 digits")).toBeVisible();
    await dlg.getByLabel("QID number (11 digits)").fill(`29${Date.now().toString().slice(-9)}`);
    await dlg.getByLabel("Nationality").fill("Egypt");
    await dlg.getByRole("button", { name: "Add employee" }).click();
    await expect(page.getByText(`${unique} was added.`)).toBeVisible();
    await page.getByRole("searchbox", { name: "Search employees" }).fill(unique);
    await page.getByRole("button", { name: new RegExp(unique) }).first().click();
    await page.getByRole("link", { name: "Open full page" }).click();
    await expect(page.getByRole("heading", { name: unique, level: 1 })).toBeVisible({ timeout: 90_000 });
    await page.getByTestId("selflink").click();
    await page.getByTestId("link-issue").click();
    await expect(page.getByTestId("link-url")).toContainText("http");
    await axe(page);
  });

  test("CSV import validates in the browser and with a server dry run", async ({ page }) => {
    await login(page);
    await page.goto("/company/employees");
    await page.getByTestId("import-csv").click();
    const csv = `name,nationality,job_title,qid_number\n${unique} CSV,India,Driver,\nX,India,Driver,12`;
    await page.getByTestId("csv-file").setInputFiles({ name: "people.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.getByText("1 of 2 rows are ready")).toBeVisible();
    await expect(page.getByText("Server check:")).toBeVisible();
    await expect(page.getByText("QID must be 11 digits")).toBeVisible();
    await page.getByTestId("csv-go").click();
    await expect(page.getByText("1 employee imported").first()).toBeVisible();
  });

  test("bulk renewal creates requests and reports per employee", async ({ page }) => {
    await login(page);
    await page.goto("/company/employees");
    await page.getByRole("searchbox", { name: "Search employees" }).fill("Ahmed");
    await page.getByRole("checkbox", { name: "Ahmed Ibrahim" }).check();
    await page.getByRole("button", { name: "Renew health cards" }).click();
    await page.getByTestId("bulk-confirm").click();
    await expect(page.getByTestId("bulk-result")).toBeVisible();
  });

  test("services journey tabs and Arabic", async ({ page }) => {
    await login(page);
    await page.goto("/company/services");
    await expect(page.getByRole("heading", { name: "Services and journey" })).toBeVisible();
    await page.getByRole("tab", { name: "Employee journey" }).click();
    await expect(page.getByText("Where is everyone?")).toBeVisible();
    await page.getByRole("tab", { name: "Bundles" }).click();
    await expect(page.getByTestId("bundle-hire")).toBeVisible();
    await axe(page);
    await page.context().addCookies([{ name: "pq_locale", value: "ar", url: "http://127.0.0.1:3312" }]);
    await page.goto("/company/employees");
    await expect(page.getByRole("heading", { name: "الموظفون", level: 1 })).toBeVisible();
    await axe(page);
  });
});
