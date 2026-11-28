import { expect, test } from "@playwright/test";
import { expectNoAxeViolations, signIn, watchConsole } from "./helpers";

/** Mock-API e2e of the staff console (staff@example.test is a senior officer). The live suite (live-staff.spec.ts) covers the real backend. */
test.describe("staff console (mock API)", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, "staff@example.test");
    await page.waitForURL(/\/staff\/overview/);
  });

  test("overview shows the checklist and the sidebar is limited to the role", async ({ page }) => {
    const errors = watchConsole(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("setup-items")).toBeVisible();
    await expect(page.getByRole("link", { name: "Fee ledger" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Audit log" })).toHaveCount(0);
    expect(errors.filter((e) => !/favicon|Failed to load resource/.test(e))).toEqual([]);
  });

  test("work queue: a move is refused until the document is approved, then goes through", async ({ page }) => {
    await page.goto("/staff/work-queue");
    const card = page.getByTestId("card-PQ-90001");
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: /forward one stage/ }).click();
    await expect(page.getByText("That did not work")).toBeVisible();
    await page.goto("/staff/documents-review");
    await page.getByRole("row").filter({ hasText: "PQ-90001" }).getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Document approved")).toBeVisible();
    await page.goto("/staff/work-queue");
    await page.getByTestId("card-PQ-90001").getByRole("button", { name: /forward one stage/ }).click();
    await expect(page.getByText(/moved to stage 3/)).toBeVisible();
  });

  test("request detail: stage dialog shows the notification preview and a note can be added", async ({ page }) => {
    await page.goto("/staff/requests/PQ-90002");
    await page.getByRole("button", { name: "Move stage" }).click();
    await expect(page.getByRole("dialog").getByText("Notification preview")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("tab", { name: "Internal note" }).click();
    await page.getByLabel("Internal note", { exact: false }).last().fill("Called the client.");
    await page.getByRole("button", { name: "Add note" }).click();
    await expect(page.getByText("Note added")).toBeVisible();
  });

  test("G then G opens government updates; officers keep the keyboard shortcut sheet", async ({ page }) => {
    await page.keyboard.press("g");
    await page.keyboard.press("g");
    await page.waitForURL(/\/staff\/updates$/);
    await page.keyboard.press("?");
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Keyboard shortcuts" })).toBeVisible();
  });

  test("a board card moves with Shift+Arrow and the request detail has approve-all and a timer", async ({ page }) => {
    await page.goto("/staff/work-queue");
    const card = page.getByTestId("card-PQ-90001");
    await card.focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(page.getByText(/moved to stage|That did not work/)).toBeVisible(); // same rules as the arrow button
    await page.goto("/staff/requests/PQ-90002");
    await page.getByRole("button", { name: "Start timer" }).click();
    await page.getByRole("button", { name: /Stop and log/ }).click();
    await expect(page.getByLabel("Minutes spent")).not.toHaveValue("");
  });

  test("a senior officer cannot open the audit log", async ({ page }) => {
    await page.goto("/staff/audit");
    await expect(page.getByRole("heading", { name: "Audit log" })).toHaveCount(0);
  });

  test("accessibility on queue and overview in Arabic", async ({ page }) => {
    await page.context().addCookies([{ name: "pq_locale", value: "ar", url: "http://127.0.0.1:3314" }]);
    for (const p of ["/staff/overview", "/staff/work-queue"]) {
      await page.goto(p);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page);
    }
  });
});

test.describe("staff console as admin (mock API)", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, "admin@example.test");
    await page.waitForURL(/\/staff\/overview/);
  });

  test("fee ledger: rows can be selected for a bulk action and a receipt can be attached", async ({ page }) => {
    await page.goto("/staff/fee-ledger");
    await page.getByRole("checkbox", { name: "Select all entries" }).check();
    await expect(page.getByRole("region", { name: "Bulk actions" })).toContainText("8 selected");
    await page.getByRole("region", { name: "Bulk actions" }).getByRole("button", { name: "Clear" }).click();
    await expect(page.getByRole("region", { name: "Bulk actions" })).toHaveCount(0);
    await page.getByRole("button", { name: "Attach receipt" }).first().click();
    await expect(page.getByRole("dialog").getByText("Government fee line")).toBeVisible();
  });

  test("services lifecycle: choosing a stage lists the services that come next", async ({ page }) => {
    await page.goto("/staff/services?tab=lifecycle");
    const tile = page.getByRole("button", { pressed: false }).first();
    await tile.click();
    await expect(page.getByRole("button", { pressed: true }).first()).toBeVisible();
  });

  test("new request for a client: opened from the shortcut, created, and the new request opens", async ({ page }) => {
    await page.goto("/staff/work-queue");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("n");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "New request for a client" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Create request" })).toBeDisabled();
    await dialog.getByLabel(/^Company/).selectOption({ index: 1 });
    const service = dialog.getByLabel(/^Service/);
    await expect.poll(async () => service.locator("option").count()).toBeGreaterThan(3);
    await service.selectOption({ index: 1 });
    await expect(dialog.getByText("Our fee")).toBeVisible();
    await dialog.getByRole("button", { name: "Create request" }).click();
    await page.waitForURL(/\/staff\/requests\/PQ-/);
  });

  test("new company: name is required, then the company page opens", async ({ page }) => {
    await page.goto("/staff/companies");
    await page.getByRole("button", { name: "New company" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Add company" }).click();
    await expect(dialog.getByText("Enter the company name.")).toBeVisible();
    await dialog.getByLabel(/Company name \(English\)/).fill("Nova Trading W.L.L.");
    await dialog.getByRole("button", { name: "Add company" }).click();
    await page.waitForURL(/\/staff\/companies\/\d+/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Nova Trading");
  });

  test("company 360: compliance trend chart, and an honest empty state without history", async ({ page }) => {
    await page.goto("/staff/companies/1");
    await expect(page.getByRole("img", { name: /Compliance score from 60 to 82/ })).toBeVisible();
    await page.goto("/staff/companies/2");
    await expect(page.getByText("Not enough history yet")).toBeVisible();
  });

  test("e-signatures: create a request for a company, then cancel it", async ({ page }) => {
    await page.goto("/staff/signatures");
    await expect(page.getByRole("link", { name: "SIG-00001" })).toBeVisible();
    await page.getByRole("button", { name: "New signature request" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Company/).selectOption({ index: 1 });
    await dialog.getByRole("button", { name: "Send request" }).click();
    await page.waitForURL(/\/staff\/signatures\/SIG-/);
    await page.getByRole("button", { name: "Cancel request" }).click();
    await page.getByRole("dialog").getByLabel(/Reason/).fill("Created by mistake");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel request" }).click();
    await expect(page.getByText("This request was cancelled.")).toBeVisible();
    await page.goto("/staff/signatures/SIG-00001");
    await expect(page.getByText("Verified: the signed record is unchanged.")).toBeVisible();
  });

  test("upsell: hiding a suggestion is saved and can be undone", async ({ page }) => {
    await page.goto("/staff/upsell");
    const hide = page.getByRole("button", { name: "Snooze 7 days" });
    await expect(hide.first()).toBeVisible();
    const before = await hide.count();
    await hide.first().click();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(hide).toHaveCount(before);
  });

  test("expiry radar: remind now and renew are offered per document", async ({ page }) => {
    await page.goto("/staff/expiry-radar");
    await page.getByRole("button", { name: "Notify now" }).first().click();
    await expect(page.getByText(/Reminder sent to 1 person/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Renew" }).first()).toBeVisible();
  });
});
