import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { uiSignIn } from "./company-login";
import { pdfBuffer, watchConsole } from "./helpers";

/**
 * LIVE company owner journey against the real backend (seed_demo): overview, add an employee, create requests (a renewal for that employee and a
 * bundle above the QAR 2,000 approval threshold), upload a requested document, see the wallet and an invoice, then Arabic and dark axe checks.
 * Owner demo login (local only): hamad.demo@example.com.
 */
const PASSWORD = "Demo-Pass-2026!";
const OWNER = "hamad.demo@example.com";
const person = `E2E Employee ${Date.now().toString().slice(-6)}`;

async function login(page: Page) {
  await uiSignIn(page, OWNER, PASSWORD, /\/company\/overview/);
}
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).include(".cd").withTags(["wcag2a", "wcag2aa"]).disableRules(["color-contrast"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 2).join(" | ")}`)).toEqual([]);
}

test.describe.serial("live: company owner journey", () => {
  test("overview shows the compliance score, the Expiry Radar and real counts", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Hamad");
    await expect(page.getByText("Are we compliant?")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Expiry Radar" })).toBeVisible();
    await expect(page.locator(".mk").first()).toBeVisible();
    await expect(page.getByText("Demo data is loaded")).toBeVisible();
    await axe(page);
    expect(errors.filter((e) => !/favicon|scroll-behavior|preload/.test(e))).toEqual([]);
  });

  test("add an employee manually", async ({ page }) => {
    await login(page);
    await page.goto("/company/employees");
    await page.getByTestId("add-employee").click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Full name").fill(person);
    await dlg.getByLabel("QID number (11 digits)").fill(`29${Date.now().toString().slice(-9)}`);
    await dlg.getByLabel("Nationality").fill("Egypt");
    await dlg.getByRole("button", { name: "Add employee" }).click();
    await expect(page.getByText(`${person} was added.`)).toBeVisible();
  });

  test("create a renewal request for the new employee through the wizard", async ({ page }) => {
    await login(page);
    await page.goto("/company/requests/new");
    await page.getByRole("searchbox", { name: "Search services" }).fill("health card renewal");
    await page.getByTestId("svc-hc-renew").getByRole("button", { name: /Health card renewal/ }).click();
    await page.getByTestId("wizard-next").click();
    await page.locator(".ep", { hasText: person }).locator("input").check();
    await page.getByTestId("wizard-next").click();
    await expect(page.getByRole("heading", { name: "Required documents" })).toBeVisible();
    await page.getByTestId("wizard-next").click();
    await expect(page.getByRole("heading", { name: "Review your request" })).toBeVisible();
    await expect(page.getByText("Government fee (at cost)").first()).toBeVisible();
    await page.getByTestId("wizard-next").click();
    await expect(page.getByRole("heading", { name: "Payment" })).toBeVisible();
    await page.getByTestId("wizard-next").click();
    await expect(page.getByTestId("wizard-done")).toBeVisible();
    const ref = (await page.getByTestId("wizard-ref").textContent()) ?? "";
    expect(ref).toMatch(/^PQ-/);
    await page.goto("/company/requests");
    await expect(page.getByTestId(`request-row-${ref}`)).toBeVisible();
    await page.getByTestId(`request-row-${ref}`).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Health card");
  });

  test("a bundle above the QAR 2,000 limit shows the approval step and is approved by the owner", async ({ page }) => {
    await login(page);
    await page.goto("/company/requests/new?bundle=launch");
    await expect(page.getByRole("heading", { name: "This request is for the company" })).toBeVisible();
    await page.getByTestId("wizard-next").click();
    await page.getByTestId("wizard-next").click();
    await expect(page.getByText("This request needs approval.")).toBeVisible();
    await page.getByTestId("wizard-next").click();
    await page.getByTestId("wizard-next").click();
    await expect(page.getByTestId("wizard-done")).toBeVisible();
  });

  test("upload a requested document after a government update, then see wallet and an invoice", async ({ page }) => {
    await login(page);
    await page.goto("/company/updates");
    await expect(page.getByRole("heading", { name: "Government updates" })).toBeVisible();
    await page.goto("/company/requested-documents");
    await expect(page.getByRole("heading", { name: "Requested documents" })).toBeVisible();
    await page.getByRole("button", { name: /^To upload/ }).click();
    await page.getByRole("button", { name: "Upload", exact: true }).first().click();
    const dlg = page.getByRole("dialog");
    await dlg.getByTestId("file-input").setInputFiles({ name: "document.pdf", mimeType: "application/pdf", buffer: pdfBuffer() });
    await dlg.getByRole("button", { name: "Send for review" }).click();
    await expect(dlg.getByRole("heading", { name: "Sent for review" })).toBeVisible();
    await dlg.getByRole("button", { name: "Done" }).click();
    await page.goto("/company/billing");
    await expect(page.getByTestId("wallet-balance")).toContainText("QAR");
    await expect(page.getByTestId("invoice-table")).toBeVisible();
    await page.getByTestId("invoice-table").getByRole("button", { name: /^INV-/ }).first().click();
    await expect(page.getByTestId("invoice-lines")).toBeVisible();
  });

  test("Arabic and dark mode on key pages have no axe violations and mirror the layout", async ({ page }) => {
    await login(page);
    await page.context().addCookies([{ name: "pq_locale", value: "ar", url: "http://127.0.0.1:3312" }]);
    for (const path of ["/company/overview", "/company/requests", "/company/requests/new"]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await axe(page);
    }
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await axe(page);
  });
});
