import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { apiSignIn } from "./company-login";
import { pdfBuffer, watchConsole } from "./helpers";

/**
 * LIVE suite for the company money screens (documents vault, renewals calendar, billing/wallet, messages, reports) against the real backend
 * seeded with seed_demo. Owner demo login: hamad.demo@example.com (local only). Company server 3312, backend 8312.
 */
const PASSWORD = "Demo-Pass-2026!";
const OWNER = "hamad.demo@example.com";

async function login(page: Page) {
  await apiSignIn(page, OWNER, PASSWORD);
}
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).include(".cd").withTags(["wcag2a", "wcag2aa"]).disableRules(["color-contrast"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 2).join(" | ")}`)).toEqual([]);
}
const ignorable = (e: string) => /favicon|Failed to load resource.*(404|402|409)/.test(e);

test.describe.serial("live: company money", () => {
  test("documents: real vault list, honest e-signature state, upload a document", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/company/documents");
    await expect(page.getByRole("heading", { name: "Documents", level: 1 })).toBeVisible();
    await expect(page.getByTestId("doc-grid")).toBeVisible();
    await expect(page.getByTestId("esign")).toBeVisible();
    await axe(page);
    await page.getByRole("button", { name: "Upload document" }).first().click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Document type").selectOption({ index: 1 });
    await dlg.getByTestId("doc-file").setInputFiles({ name: "insurance.pdf", mimeType: "application/pdf", buffer: pdfBuffer() });
    await dlg.getByLabel("Expiry date").fill("2027-09-30");
    await dlg.getByRole("button", { name: "Save to vault" }).click();
    await expect(dlg.getByText("Saved to your vault").first()).toBeVisible();
    await dlg.getByRole("button", { name: "Done" }).click();
    expect(errors.filter((e) => !ignorable(e))).toEqual([]);
  });

  test("renewals: calendar, list, ICS download", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/company/renewals");
    await expect(page.getByRole("heading", { name: "Renewals", level: 1 })).toBeVisible();
    await expect(page.getByTestId("calendar")).toBeVisible();
    await expect(page.getByTestId("renewal-row").first()).toBeVisible();
    await axe(page);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Export to calendar/ }).click()]);
    expect(download.suggestedFilename()).toBe("proqatar-renewals.ics");
    const text = await (await import("node:fs/promises")).readFile((await download.path())!, "utf8");
    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).toContain("BEGIN:VEVENT");
    expect(errors.filter((e) => !ignorable(e))).toEqual([]);
  });

  test("billing: wallet, invoices, invoice view, top-up by bank transfer proof", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/company/billing");
    await expect(page.getByRole("heading", { name: "Billing", level: 1 })).toBeVisible();
    await expect(page.getByTestId("wallet-balance")).toContainText("QAR");
    await expect(page.getByTestId("invoice-table")).toBeVisible();
    await expect(page.getByTestId("no-card")).toBeVisible();
    await axe(page);
    // invoice detail shows our fee and the government fee separately
    await page.getByTestId("invoice-table").getByRole("button", { name: /^INV-/ }).first().click();
    await expect(page.getByTestId("invoice-lines")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
    // top-up: needs reference and proof
    await page.getByRole("button", { name: "Top up" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByRole("button", { name: "Send top-up request" }).click();
    await expect(dlg.getByText("Enter an amount.")).toBeVisible();
    await dlg.getByLabel("Amount (QAR)").fill("1500");
    await dlg.getByLabel("Transfer reference").fill(`E2E-${Date.now()}`);
    await dlg.getByTestId("proof-file").setInputFiles({ name: "proof.pdf", mimeType: "application/pdf", buffer: pdfBuffer() });
    await dlg.getByRole("button", { name: "Send top-up request" }).click();
    await expect(page.getByText(/waiting for our check/i)).toBeVisible();
    expect(errors.filter((e) => !ignorable(e))).toEqual([]);
  });

  test("messages: threads from real requests, send a message", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/company/messages");
    await expect(page.getByRole("heading", { name: "Messages", level: 1 })).toBeVisible();
    await expect(page.getByRole("tab").first()).toBeVisible();
    await axe(page);
    const text = `Hello from e2e ${Date.now()}`;
    await page.getByLabel("Write a message").fill(text);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByTestId("bubble").filter({ hasText: text })).toBeVisible();
    expect(errors.filter((e) => !ignorable(e))).toEqual([]);
  });

  test("reports: charts, cost per employee, CSV export, Arabic RTL", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/company/reports");
    await expect(page.getByRole("heading", { name: "Reports", level: 1 })).toBeVisible();
    await expect(page.getByTestId("cost-bars")).toBeVisible();
    await expect(page.getByTestId("report-paper")).toBeVisible();
    await axe(page);
    await page.getByRole("button", { name: "Export CSV" }).click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Cost per employee" }).click()]);
    expect(download.suggestedFilename()).toContain("cost-per-employee");
    await page.context().addCookies([{ name: "pq_locale", value: "ar", url: "http://127.0.0.1:3312" }]);
    await page.goto("/company/billing");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "الفواتير", level: 1 })).toBeVisible();
    await axe(page);
    expect(errors.filter((e) => !ignorable(e))).toEqual([]);
  });
});
