import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { apiSignIn } from "./company-login";
import { watchConsole } from "./helpers";

/**
 * LIVE suite for e-signature, reminders, the score trend and the updates dismiss against the real backend seeded with seed_demo.
 * Owner demo login (local only). Company server 3312, backend 8312. Run on a freshly seeded copy database.
 */
const PASSWORD = "Demo-Pass-2026!";
const OWNER = "hamad.demo@example.com";

async function login(page: Page, identifier = OWNER) {
  await apiSignIn(page, identifier, PASSWORD);
}
async function axe(page: Page, scope = ".cd") {
  const r = await new AxeBuilder({ page }).include(scope).withTags(["wcag2a", "wcag2aa"]).disableRules(["color-contrast"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 2).join(" | ")}`)).toEqual([]);
}
const ignorable = (e: string) => /favicon|Failed to load resource.*(404|402|409)/.test(e);

test.describe.serial("live: company trust", () => {
  test("e-signature: list, sign by typed name, view the verified record", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/company/documents");
    const section = page.getByTestId("esign");
    await expect(section).toBeVisible();
    await expect(page.getByTestId("esign-list").getByRole("listitem")).toHaveCount(2);
    await axe(page);
    // the open authorisation: validation first, then a real signature
    await page.getByTestId("sign-SIG-00002").click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByTestId("sign-body")).toContainText(/authoris/i);
    const hash = await dlg.getByTestId("sign-hash").innerText();
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    await axe(page, "[role=dialog]");
    await dlg.getByTestId("sign-submit").click();
    await expect(dlg.getByText("Type your full name.")).toBeVisible();
    await expect(dlg.getByText("A QID has 11 digits.")).toBeVisible();
    await dlg.getByTestId("sign-typed").fill("Hamad Al-Kuwari");
    await dlg.getByTestId("sign-idnumber").fill("12345");
    await dlg.getByTestId("sign-accept").check();
    await dlg.getByTestId("sign-submit").click();
    await expect(dlg.getByText("A QID has 11 digits.")).toBeVisible();
    await dlg.getByTestId("sign-idnumber").fill("28450000001");
    await dlg.getByTestId("sign-submit").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("sig-SIG-00002")).toContainText("Signed");
    // view: verification passes and the printable record opens
    await page.getByTestId("sig-SIG-00002").getByRole("button", { name: /View/ }).click();
    const view = page.getByRole("dialog");
    await expect(view.getByText("Record verified")).toBeVisible();
    const [popup] = await Promise.all([page.context().waitForEvent("page"), view.getByTestId("sig-record").click()]);
    await popup.waitForLoadState();
    await expect(popup.locator("body")).toContainText("SIG-00002");
    await popup.close();
    const [download] = await Promise.all([page.waitForEvent("download"), view.getByTestId("sig-cert").click()]);
    expect(download.suggestedFilename()).toBe("SIG-00002-certificate.json");
    await view.getByRole("button", { name: "Close" }).first().click();
    expect(errors.filter((e) => !ignorable(e))).toEqual([]);
  });

  test("e-signature: request a power of attorney, sign by drawing, then decline another request", async ({ page }) => {
    await login(page);
    await page.goto("/company/documents");
    await page.getByTestId("esign-request").click();
    await page.getByRole("dialog").getByLabel(/Power of attorney/).check();
    await page.getByTestId("esign-request-go").click();
    await expect(page.getByTestId("esign-list").getByRole("listitem")).toHaveCount(3);
    const pending = page.getByTestId("esign-list").getByRole("listitem").filter({ hasText: "Awaiting signature" });
    await expect(pending).toHaveCount(1);
    await pending.getByRole("button", { name: "Sign now" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByRole("button", { name: "Draw" }).click();
    await dlg.getByTestId("sign-submit").click();
    await expect(dlg.getByText("Draw your signature first.")).toBeVisible();
    const box = (await dlg.getByTestId("sig-canvas").boundingBox())!;
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 30 + i * 18, box.y + box.height / 2 + Math.sin(i) * 25);
    await page.mouse.up();
    await expect(dlg.getByTestId("sig-canvas")).toHaveAttribute("data-dirty", "1");
    await dlg.getByTestId("sign-idnumber").fill("28450000001");
    await dlg.getByTestId("sign-accept").check();
    await dlg.getByTestId("sign-submit").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("esign-list").getByRole("listitem").filter({ hasText: "Signed" })).toHaveCount(3);
    // decline: ask for an authorisation again and decline it
    await page.getByTestId("esign-request").click();
    await page.getByRole("dialog").getByLabel(/^Authorisation/).check();
    await page.getByTestId("esign-request-go").click();
    const open = page.getByTestId("esign-list").getByRole("listitem").filter({ hasText: "Awaiting signature" });
    await expect(open).toHaveCount(1);
    await open.getByRole("button", { name: "Decline" }).click();
    await page.getByRole("dialog").getByLabel("Reason (optional)").fill("Sent by mistake");
    await page.getByTestId("decline-go").click();
    await expect(page.getByTestId("esign-list").getByRole("listitem").filter({ hasText: "Declined" })).toHaveCount(1);
  });

  test("reminders: per-document setting, remind now (already sent recently), per-employee panel", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/company/documents");
    await expect(page.getByTestId("reminders")).toBeVisible();
    await page.getByTestId("reminders-toggle").click();
    await expect(page.getByTestId("reminders")).toContainText("Account default");
    const bell = page.locator("[data-testid^=doc-remind-]").first();
    await bell.click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByTestId("reminder-form")).toBeVisible();
    await axe(page, "[role=dialog]");
    await dlg.getByTestId("reminder-custom").check();
    await dlg.getByLabel("60 days before").check();
    await dlg.getByTestId("reminder-save").click();
    await expect(dlg.getByTestId("reminder-reset")).toBeVisible();
    await dlg.getByTestId("remind-now").click();
    await expect(dlg.getByTestId("remind-result")).toContainText(/Reminder sent|nobody to notify|already sent recently/);
    await dlg.getByTestId("remind-now").click();
    await expect(dlg.getByTestId("remind-result")).toContainText("already sent recently");
    await dlg.getByTestId("reminder-reset").click();
    await dlg.getByRole("button", { name: "Close" }).first().click();
    expect(errors.filter((e) => !ignorable(e))).toEqual([]);
  });

  test("employee page has the reminder panel", async ({ page }) => {
    await login(page);
    await page.goto("/company/employees/5");
    await expect(page.getByTestId("employee-reminders")).toBeVisible();
    await page.getByTestId("employee-reminder-open").click();
    await expect(page.getByRole("dialog").getByTestId("reminder-form")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
  });

  test("overview: the score trend chart from recorded history", async ({ page }) => {
    await login(page);
    await page.goto("/company/overview");
    const chart = page.getByTestId("trend-chart");
    await expect(chart).toBeVisible();
    await expect(chart.locator("svg")).toHaveAttribute("aria-label", /Compliance score over the last 90 days/);
    await expect(chart).toContainText(/Up|Down|No change/);
  });

  test("updates: dismiss with undo, list dismissed, restore", async ({ page }) => {
    await login(page);
    await page.goto("/company/updates");
    const rows = page.locator("[data-testid^=update-]:not([data-testid^=update-dismiss]):not([data-testid^=update-undo])");
    await expect(rows.first()).toBeVisible();
    const before = await rows.count();
    expect(before).toBeGreaterThan(0);
    await page.locator("[data-testid^=update-dismiss-]").first().click();
    await expect(page.getByTestId("update-undo")).toBeVisible();
    await expect(rows).toHaveCount(before - 1);
    await page.getByTestId("update-undo-btn").click();
    await expect(rows).toHaveCount(before);
    await page.locator("[data-testid^=update-dismiss-]").first().click();
    await expect(rows).toHaveCount(before - 1);
    await page.getByRole("button", { name: "Dismissed" }).click();
    await expect(rows).toHaveCount(1);
    await page.locator("[data-testid^=update-dismiss-]").first().click();
    await page.getByRole("button", { name: "Active" }).click();
    await expect(rows).toHaveCount(before);
  });

  test("Arabic RTL: documents with e-signature and reminders, and the sign dialog", async ({ page }) => {
    await login(page);
    await page.context().addCookies([{ name: "pq_locale", value: "ar", url: "http://127.0.0.1:3312" }]);
    await page.goto("/company/documents");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByTestId("esign")).toContainText("التوقيع الإلكتروني");
    await axe(page);
    await page.locator("[data-testid^=doc-remind-]").first().click();
    await expect(page.getByRole("dialog").getByTestId("reminder-form")).toBeVisible();
    await axe(page, "[role=dialog]");
  });
});
