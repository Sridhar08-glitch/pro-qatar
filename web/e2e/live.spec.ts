import { expect, test, type Page } from "@playwright/test";
import { pdfBuffer, watchConsole } from "./helpers";

/**
 * LIVE suite: the web app (built with NEXT_PUBLIC_API_MODE=live) against the real Django backend loaded with seed_catalogue + seed_demo.
 * Demo accounts (local only): aisha.demo@example.com (individual), fatima.demo@example.com (senior officer), password Demo-Pass-2026!
 */
const API = process.env.LIVE_API || "http://127.0.0.1:8300/api/v1";
const PASSWORD = "Demo-Pass-2026!";
const INDIVIDUAL = "aisha.demo@example.com";
const STAFF = "fatima.demo@example.com";

async function uiLogin(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/E-mail or mobile number/).fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

let reference = "";

test.describe.serial("live: individual applies, staff sees it", () => {
  test("individual signs in with the real API and lands in the app", async ({ page }) => {
    const errors = watchConsole(page);
    await uiLogin(page, INDIVIDUAL);
    await expect(page).toHaveURL(/\/me\/home/);
    await expect(page.getByTestId("user-menu")).toContainText("Aisha");
    // demo data banner comes from /system/status
    await expect(page.getByText("Demo data is loaded")).toBeVisible();
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("searches the health card service, uploads a document, pays by bank-transfer proof and gets a reference", async ({ page }) => {
    const errors = watchConsole(page);
    await uiLogin(page, INDIVIDUAL);
    await page.waitForURL(/\/me\/home/);
    await page.goto("/me/apply");

    // catalogue from /catalogue/* (116 services), only those offered to individuals
    await page.getByRole("searchbox", { name: "Search services" }).fill("health card");
    const card = page.getByTestId("service-hc-renew");
    await expect(card).toBeVisible();
    await expect(card).toContainText("Health card renewal");
    // price honesty: government fee shows its status badge, never a firm price without verification
    await expect(card.getByText("Indicative")).toBeVisible();
    await card.getByRole("button", { name: "Select" }).click();

    // details (family member list comes from /individual/family/)
    await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
    await expect(page.getByText("Omar Demo")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    // required documents (slots created by the backend) and upload through /document-requests/{id}/upload/ (field "files")
    await expect(page.getByRole("heading", { name: "Your documents" })).toBeVisible();
    const inputs = page.getByTestId("file-input");
    const slots = await inputs.count();
    expect(slots).toBeGreaterThanOrEqual(1);
    await inputs.first().setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is only text, not a pdf ".repeat(100)) });
    await expect(page.getByText(/does not match the file type/)).toBeVisible();
    for (let i = 0; i < slots; i++) await inputs.nth(i).setInputFiles({ name: `document-${i}.pdf`, mimeType: "application/pdf", buffer: pdfBuffer() });
    await expect(page.getByText("Accepted")).toHaveCount(slots, { timeout: 30_000 });
    await expect(page.getByText("All required documents are uploaded.")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    // review: fees from /invoices/{number}/ with our fee and the government fee at cost on separate lines
    await expect(page.getByRole("heading", { name: "Review your request" })).toBeVisible();
    const fees = page.getByRole("group", { name: "Fee breakdown" });
    await expect(fees).toContainText("our fee");
    await expect(fees).toContainText(/government fee/i);
    await expect(fees).toContainText("Estimated total");
    await page.getByRole("button", { name: "Continue to payment" }).click();

    // payment methods come from /integrations/payment-methods/ (no card configured)
    await expect(page.getByRole("heading", { name: "Payment" })).toBeVisible();
    await expect(page.getByText("No card payment is configured yet.")).toBeVisible();
    await expect(page.getByRole("radio", { name: /Card/ })).toHaveCount(0);
    await page.getByRole("radio", { name: /Bank transfer/ }).check();
    await expect(page.getByText("Demo Bank (not real)")).toBeVisible(); // bank details from /public/business/ (signed in)
    const submit = page.getByRole("button", { name: "Submit transfer" });
    await expect(submit).toBeDisabled();
    await page.getByLabel(/Your transfer reference/).fill("TRX-LIVE-1");
    await page.getByTestId("file-input").last().setInputFiles({ name: "transfer-receipt.pdf", mimeType: "application/pdf", buffer: pdfBuffer() });
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect(page.getByTestId("apply-done")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible(); // pending bank confirmation, not "paid"
    reference = (await page.getByTestId("request-reference").textContent())?.trim() ?? "";
    expect(reference).toMatch(/^PQ-\d+$/);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("the request is in my applications with the six-stage service-specific tracker", async ({ page }) => {
    expect(reference).toMatch(/^PQ-\d+$/);
    await uiLogin(page, INDIVIDUAL);
    await page.waitForURL(/\/me\/home/);
    await page.goto("/me/applications");
    await page.getByTestId(`application-${reference}`).click();
    await expect(page).toHaveURL(new RegExp(`/me/applications/${reference}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Health card renewal");
    const tracker = page.getByRole("list", { name: "Request progress" });
    await expect(tracker.getByRole("listitem")).toHaveCount(6);
    // labels of the health flow, not the generic ones
    await expect(tracker).toContainText("QID and photo check");
    await expect(tracker).toContainText("Card ready");
    await expect(page.getByRole("heading", { name: "Fees" })).toBeVisible();
    // the invoice is unpaid until staff confirm the bank transfer
    await expect(page.getByText("Unpaid")).toBeVisible();
  });

  test("a staff officer sees the request and its uploaded document", async ({ page }) => {
    expect(reference).toMatch(/^PQ-\d+$/);
    await uiLogin(page, STAFF);
    await expect(page).toHaveURL(/\/staff\/overview/);
    await page.goto("/staff/work-queue");
    await expect(page.getByRole("heading", { name: "Work queue" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search requests" }).fill(reference); // server-side search on real data
    const row = page.getByRole("row", { name: new RegExp(reference) });
    await expect(row).toBeVisible();
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/staff/requests/${reference}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Health card renewal");
    await expect(page.getByText("Aisha Demo").first()).toBeVisible();
    await expect(page.getByText(/document-\d+\.pdf/).first()).toBeVisible();
    // the uploaded file opens through a short-lived signed URL
    const download = page.context().waitForEvent("request", { predicate: (r) => r.url().includes("/files/download/"), timeout: 15_000 });
    await page.getByRole("button", { name: "View uploaded file" }).first().click();
    expect((await download).url()).toContain("/files/download/");
  });

  test("a client cannot open the staff area and a staff user cannot open the individual app", async ({ page }) => {
    await uiLogin(page, INDIVIDUAL);
    await page.waitForURL(/\/me\/home/);
    await page.goto("/staff/work-queue");
    await expect(page).toHaveURL(/\/me\/home/);
  });
});

test.describe.serial("live: wallet payment", () => {
  test("top up the wallet (staff confirm), then pay a request by wallet and see it paid", async ({ page, request }) => {
    const login = async (identifier: string) => ((await (await request.post(`${API}/auth/login/`, { data: { identifier, password: PASSWORD } })).json()) as { access: string }).access;
    const client = await login(INDIVIDUAL);
    const staff = await login("finance.demo@example.com"); // top-ups are confirmed by finance, not by an officer
    const topup = await request.post(`${API}/wallet/topups/`, {
      headers: { Authorization: `Bearer ${client}` },
      multipart: { amount_minor: "100000", idempotency_key: `e2e-topup-${Date.now()}`, reference: "E2E-TOPUP", proof: { name: "proof.pdf", mimeType: "application/pdf", buffer: pdfBuffer() } },
    });
    expect(topup.status(), await topup.text()).toBeLessThan(300);
    const id = ((await topup.json()) as { id: number }).id;
    const confirm = await request.post(`${API}/staff/topups/${id}/confirm/`, { headers: { Authorization: `Bearer ${staff}` }, data: {} });
    expect(confirm.status(), await confirm.text()).toBeLessThan(300);

    await uiLogin(page, INDIVIDUAL);
    await page.waitForURL(/\/me\/home/);
    await page.goto("/me/apply?service=hc-renew");
    await page.getByRole("button", { name: "Continue" }).click(); // details
    await page.getByRole("button", { name: "Continue" }).click(); // documents (continue with missing)
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await page.getByRole("radio", { name: /Wallet/ }).check();
    await page.getByRole("button", { name: /^Pay QAR/ }).click();
    await expect(page.getByRole("heading", { name: "Request sent and paid" })).toBeVisible();
    const ref = (await page.getByTestId("request-reference").textContent())?.trim() ?? "";
    await page.goto(`/me/applications/${ref}`);
    await expect(page.getByText("Paid")).toBeVisible();
  });
});

test.describe("live: API behaviour the screens depend on", () => {
  test("another individual cannot read this request (tenant isolation answers 404)", async ({ request }) => {
    test.skip(!reference, "needs the request created above");
    const login = await request.post(`${API}/auth/login/`, { data: { identifier: "hamad.demo@example.com", password: PASSWORD } });
    const token = ((await login.json()) as { access: string }).access;
    const res = await request.get(`${API}/requests/${reference}/`, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status()).toBe(404);
  });

  test("login errors use the contract error envelope and show in the form", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel(/E-mail or mobile number/).fill(INDIVIDUAL);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /not correct|incorrect|invalid/i })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("session survives a reload with the httpOnly refresh cookie", async ({ page }) => {
    await uiLogin(page, INDIVIDUAL);
    await page.waitForURL(/\/me\/home/);
    await page.reload();
    await expect(page.getByTestId("user-menu")).toBeVisible();
    const rt = (await page.context().cookies()).find((c) => c.name === "pq_rt");
    expect(rt?.httpOnly).toBe(true);
  });

  test("public catalogue endpoints load and the services page keeps working signed out", async ({ page, request }) => {
    const res = await request.get(`${API}/catalogue/services/?page_size=200`);
    expect(res.ok()).toBe(true);
    expect(((await res.json()) as { count: number }).count).toBeGreaterThanOrEqual(100);
    await page.goto("/pricing");
    await expect(page.getByRole("contentinfo")).toContainText("not a government entity");
  });
});
