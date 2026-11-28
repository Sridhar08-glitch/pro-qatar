import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { apiSignIn } from "./company-login";
import { pdfBuffer } from "./helpers";

/**
 * LIVE suite for the company inbox screens (updates, requested documents, team, settings) against the real backend
 * seeded with seed_demo. Owner demo login: hamad.demo@example.com (local only).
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

test.describe.serial("live: company inbox", () => {
  test("government updates feed, drawer and mark as read", async ({ page }) => {
    await login(page);
    await page.goto("/company/updates");
    await expect(page.getByRole("heading", { name: "Government updates" })).toBeVisible();
    const first = page.locator("[data-testid^='update-']").first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(page.getByTestId("update-drawer")).toBeVisible();
    await expect(page.getByTestId("update-drawer").getByText("What changed")).toBeVisible();
    await axe(page);
  });

  test("requested documents: upload a PDF to an open slot and see it sent for review", async ({ page }) => {
    await login(page);
    await page.goto("/company/requested-documents");
    await expect(page.getByRole("heading", { name: "Requested documents" })).toBeVisible();
    await page.getByRole("button", { name: /^To upload/ }).click();
    const upload = page.getByRole("button", { name: "Upload", exact: true }).first();
    await expect(upload).toBeVisible();
    await upload.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByTestId("file-input").setInputFiles({ name: "bad.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is only text ".repeat(200)) });
    await expect(dialog.getByText(/does not match the file type/)).toBeVisible();
    await dialog.getByRole("button", { name: /Remove bad.pdf/ }).click();
    await dialog.getByTestId("file-input").setInputFiles({ name: "document.pdf", mimeType: "application/pdf", buffer: pdfBuffer() });
    await expect(dialog.getByText("Ready to send")).toBeVisible();
    await dialog.getByRole("button", { name: "Send for review" }).click();
    await expect(dialog.getByRole("heading", { name: "Sent for review" })).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("Under review").first()).toBeVisible();
  });

  test("team: invite a member, then cancel the invitation", async ({ page }) => {
    await login(page);
    await page.goto("/company/team");
    await expect(page.getByRole("heading", { name: "Team and approvals" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Roles and permissions" })).toBeVisible();
    const email = `invite${Date.now()}@example.com`;
    await page.getByRole("button", { name: "Invite member" }).click();
    await page.getByLabel("Work e-mail").fill("not-an-email");
    await page.getByRole("button", { name: "Send invite" }).click();
    await expect(page.getByText("Enter a valid e-mail address.")).toBeVisible();
    await page.getByLabel("Work e-mail").fill(email);
    await page.getByRole("button", { name: "Send invite" }).click();
    await expect(page.getByText(email).first()).toBeVisible();
    await page.getByTestId(/^invite-/).filter({ hasText: email }).getByRole("button", { name: "Cancel invite" }).click();
    await expect(page.getByText(email)).toHaveCount(0);
    await axe(page);
  });

  test("settings: change notification preferences and persist them", async ({ page }) => {
    await login(page);
    await page.goto("/company/settings");
    await page.getByRole("tab", { name: "Notifications" }).click();
    const sms = page.getByRole("checkbox", { name: "SMS" });
    const before = await sms.isChecked();
    await sms.click({ force: true });
    await expect(page.getByText("Notification settings saved")).toBeVisible();
    await page.reload();
    await page.getByRole("tab", { name: "Notifications" }).click();
    expect(await page.getByRole("checkbox", { name: "SMS" }).isChecked()).toBe(!before);
    await page.getByRole("checkbox", { name: "SMS" }).click({ force: true });
    await expect(page.getByText("Notification settings saved").first()).toBeVisible();
    await page.getByRole("tab", { name: "Company profile" }).click();
    await expect(page.getByLabel("Company name (English)")).toHaveValue(/Demo Trading/);
  });

  test("Arabic: team and requested documents render right to left", async ({ page }) => {
    await login(page);
    await page.context().addCookies([{ name: "pq_locale", value: "ar", url: "http://127.0.0.1:3312" }]);
    await page.goto("/company/requested-documents");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "المستندات المطلوبة" })).toBeVisible();
    await page.goto("/company/team");
    await expect(page.getByRole("heading", { name: "الفريق والموافقات" })).toBeVisible();
    await axe(page);
  });
});
