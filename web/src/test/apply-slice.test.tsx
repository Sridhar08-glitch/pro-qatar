import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApplyWizard } from "@/features/apply/ApplyWizard";
import { INDIVIDUAL, installMockFetch, makeFile, mockTransport, renderUi } from "./utils";

let restore: () => void;
beforeEach(() => {
  restore = installMockFetch();
  globalThis.__nav.search = "";
});
afterEach(() => restore());

async function pick(user: ReturnType<typeof userEvent.setup>, serviceId: string) {
  const card = await screen.findByTestId(`service-${serviceId}`);
  await user.click(within(card).getByRole("button", { name: "Select" }));
}

async function fillDetails(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("heading", { name: "Your details" });
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Your documents" });
}

describe("Reference slice: individual applies for a service", () => {
  it("searches the catalogue and shows prices with their status", async () => {
    const user = userEvent.setup();
    renderUi(<ApplyWizard uploadTransport={mockTransport} />, { user: INDIVIDUAL });
    await screen.findByTestId("service-rp-renew");
    await user.type(screen.getByRole("searchbox", { name: "Search services" }), "health card");
    await waitFor(() => expect(screen.queryByTestId("service-rp-renew")).toBeNull());
    expect(screen.getByTestId("service-hc-renew")).toBeInTheDocument();
    expect(screen.getByText(/^\d+ services?$/)).toBeInTheDocument();
    expect(screen.getAllByText(/Indicative|Verified|To be confirmed/).length).toBeGreaterThan(0);
  });

  it("shows only services offered to individuals", async () => {
    renderUi(<ApplyWizard uploadTransport={mockTransport} />, { user: INDIVIDUAL });
    await screen.findByTestId("service-rp-renew");
    expect(screen.queryByTestId("service-cr-llc")).toBeNull();
  });

  it("runs the whole flow: details, document upload, review, wallet payment, confirmation", async () => {
    const user = userEvent.setup();
    renderUi(<ApplyWizard uploadTransport={mockTransport} />, { user: INDIVIDUAL });
    await pick(user, "rp-renew");
    await fillDetails(user);

    // upload one file into every required slot
    const inputs = screen.getAllByTestId("file-input");
    expect(inputs.length).toBeGreaterThanOrEqual(2);
    for (const input of inputs) await user.upload(input, makeFile("scan.pdf", "pdf"));
    await waitFor(() => expect(screen.getAllByText("Accepted").length).toBe(inputs.length), { timeout: 8000 });
    expect(await screen.findByText("All required documents are uploaded.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { name: "Review your request" });
    const fees = screen.getByRole("group", { name: "Fee breakdown" });
    expect(within(fees).getByText(/\(our fee\)/)).toBeInTheDocument();
    expect(within(fees).getAllByText(/government fee/i).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Continue to payment" }));

    await screen.findByRole("heading", { name: "Payment" });
    expect(await screen.findByText("No card payment is configured yet.")).toBeInTheDocument();
    await user.click(await screen.findByRole("radio", { name: /Wallet/ }));
    await user.click(screen.getByRole("button", { name: /^Pay QAR/ }));

    const done = await screen.findByTestId("apply-done", undefined, { timeout: 8000 });
    expect(within(done).getByTestId("request-reference")).toHaveTextContent(/^PQ-\d+$/);
    expect(within(done).getByRole("heading", { name: "Request sent and paid" })).toBeInTheDocument();
    expect(within(done).getAllByRole("listitem").length).toBe(6);
  });

  it("surfaces a rejected upload with its reason and keeps the slot open", async () => {
    const user = userEvent.setup();
    renderUi(<ApplyWizard uploadTransport={mockTransport} />, { user: INDIVIDUAL });
    await pick(user, "rp-renew");
    await fillDetails(user);
    await user.upload(screen.getAllByTestId("file-input")[0]!, makeFile("corrupt-scan.pdf", "pdf"));
    expect(await screen.findByText(/could not be read/, undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText("Rejected")).toBeInTheDocument();
  });

  it("lets the user continue with missing documents and says what is missing", async () => {
    const user = userEvent.setup();
    renderUi(<ApplyWizard uploadTransport={mockTransport} />, { user: INDIVIDUAL });
    await pick(user, "rp-renew");
    await fillDetails(user);
    expect(screen.getByText(/documents are still missing/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/missing/)).toBeInTheDocument();
  });

  it("renders in Arabic with right-to-left direction", async () => {
    renderUi(<ApplyWizard uploadTransport={mockTransport} />, { user: INDIVIDUAL, locale: "ar" });
    expect(await screen.findByRole("heading", { name: "تقديم طلب خدمة" })).toBeInTheDocument();
    expect(document.documentElement.dir).toBe("rtl");
  });
});
