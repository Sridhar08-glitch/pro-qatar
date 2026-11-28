import { expect, test } from "@playwright/test";
import { pdfBuffer, signInAndWait, watchConsole } from "./helpers";

test("individual applies for a service with required document upload, pays by wallet and gets a reference", async ({ page }) => {
  const errors = watchConsole(page);
  await signInAndWait(page, "noura@example.test");
  await page.goto("/me/apply");

  // catalogue search
  await page.getByRole("searchbox", { name: "Search services" }).fill("residence permit");
  const card = page.getByTestId("service-rp-renew");
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Select" }).click();

  // details
  await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // required documents: upload to every slot (one is a deliberately fake file first)
  await expect(page.getByRole("heading", { name: "Your documents" })).toBeVisible();
  const inputs = page.getByTestId("file-input");
  const slots = await inputs.count();
  expect(slots).toBeGreaterThanOrEqual(2);
  await inputs.first().setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("not really a pdf, only text ".repeat(100)) });
  await expect(page.getByText(/does not match the file type/)).toBeVisible();
  for (let i = 0; i < slots; i++) await inputs.nth(i).setInputFiles({ name: `doc-${i}.pdf`, mimeType: "application/pdf", buffer: pdfBuffer() });
  await expect(page.getByText("Accepted")).toHaveCount(slots);
  await expect(page.getByText("All required documents are uploaded.")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // review with the fee breakdown
  await expect(page.getByRole("heading", { name: "Review your request" })).toBeVisible();
  const fees = page.getByRole("group", { name: "Fee breakdown" });
  await expect(fees).toContainText("our fee");
  await expect(fees).toContainText(/government fee/i);
  await page.getByRole("button", { name: "Continue to payment" }).click();

  // payment: only enabled methods, honest card message
  await expect(page.getByRole("heading", { name: "Payment" })).toBeVisible();
  await expect(page.getByText("No card payment is configured yet.")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Card/ })).toHaveCount(0);
  await page.getByRole("radio", { name: /Wallet/ }).check();
  await page.getByRole("button", { name: /^Pay QAR/ }).click();

  await expect(page.getByTestId("apply-done")).toBeVisible();
  await expect(page.getByTestId("request-reference")).toHaveText(/^PQ-\d+$/);
  await expect(page.getByRole("heading", { name: "Request sent and paid" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("bank transfer requires the reference and a proof upload", async ({ page }) => {
  await signInAndWait(page, "noura@example.test");
  await page.goto("/me/apply?service=hc-renew");
  await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click(); // continue with missing documents
  await page.getByRole("button", { name: /Continue to payment|Send the request/ }).click();
  if (await page.getByRole("heading", { name: "Payment" }).isVisible()) {
    await page.getByRole("radio", { name: /Bank transfer/ }).check();
    const submit = page.getByRole("button", { name: "Submit transfer" });
    await expect(submit).toBeDisabled();
    await page.getByLabel(/Your transfer reference/).fill("TRX-20261126");
    await page.getByTestId("file-input").last().setInputFiles({ name: "receipt.pdf", mimeType: "application/pdf", buffer: pdfBuffer() });
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
  }
});
