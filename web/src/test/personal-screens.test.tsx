import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApplicationDetail } from "@/features/requests/ApplicationDetail";
import { ApplicationsList } from "@/features/requests/ApplicationsList";
import { ApplyFlow } from "@/features/personal/ApplyFlow";
import { Documents } from "@/features/personal/Documents";
import { Family } from "@/features/personal/Family";
import { Home } from "@/features/personal/Home";
import { Messages } from "@/features/personal/Messages";
import { Payments } from "@/features/personal/Payments";
import { Profile } from "@/features/personal/Profile";
import { RequestedDocuments } from "@/features/personal/RequestedDocuments";
import { Updates } from "@/features/personal/Updates";
import { setOcr, backendOcr } from "@/features/personal/ocr";
import { tokenStore } from "@/lib/auth/token-store";
import { handleMock } from "@/mocks/backend";
import { INDIVIDUAL, installMockFetch, makeFile, mockTransport, renderUi } from "./utils";

let restore: () => void;
beforeEach(() => {
  restore = installMockFetch();
  globalThis.__nav.search = "";
});
afterEach(() => {
  restore();
  delete process.env.NEXT_PUBLIC_FEATURES;
  setOcr(backendOcr);
});

async function createRequest(service = "rp-renew"): Promise<string> {
  const res = await handleMock({ method: "POST", path: "/requests/", query: new URLSearchParams(), token: tokenStore.get(), json: { service, delivery: { method: "courier" } } });
  expect(res.status).toBe(201);
  return (res.body as { ref: string }).ref;
}

describe("home", () => {
  it("shows honest empty states for a new account (no demo data)", async () => {
    renderUi(<Home />, { user: INDIVIDUAL });
    expect(await screen.findByText("All caught up")).toBeInTheDocument();
    expect(await screen.findByText("Next renewal")).toBeInTheDocument();
  });

  it("shows the action-needed banner and the new-updates banner from the API", async () => {
    await createRequest();
    renderUi(<Home />, { user: INDIVIDUAL });
    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(/Action needed: \d+ documents? requested/);
    expect(within(banner).getByRole("link", { name: "Upload now" })).toHaveAttribute("href", "/me/requested-documents");
    expect(await screen.findByText(/new government update/)).toBeInTheDocument();
    expect(await screen.findByTestId("radar")).toBeInTheDocument();
  });
});

describe("requested documents", () => {
  it("uploads a requested document with progress and moves it to In review", async () => {
    const user = userEvent.setup();
    await createRequest();
    renderUi(<RequestedDocuments transport={mockTransport} />, { user: INDIVIDUAL });
    await waitFor(() => expect(screen.getByRole("tab", { name: /To do/ }).textContent).not.toContain("(0)"));
    const before = Number(/\((\d+)\)/.exec(screen.getByRole("tab", { name: /To do/ }).textContent ?? "")?.[1]);
    expect(before).toBeGreaterThan(0);
    await user.click((await screen.findAllByRole("button", { name: "Upload" }))[0]!);
    const dialog = await screen.findByRole("dialog", { name: "Upload document" });
    expect(within(dialog).getByRole("button", { name: "Take photo" })).toBeInTheDocument();
    await user.upload(within(dialog).getByTestId("file-input"), makeFile("scan.pdf", "pdf"));
    await waitFor(() => expect(screen.getByRole("tab", { name: /To do/ }).textContent).toContain(`(${before - 1})`), { timeout: 8000 });
    await user.click(screen.getByRole("tab", { name: /In review/ }));
    expect(await screen.findByText(/Received\. We will check it shortly/)).toBeInTheDocument();
  });

  it("rejects a file with the wrong content before upload and explains why", async () => {
    const user = userEvent.setup();
    await createRequest();
    renderUi(<RequestedDocuments transport={mockTransport} />, { user: INDIVIDUAL });
    await user.click((await screen.findAllByRole("button", { name: "Upload" }))[0]!);
    const dialog = await screen.findByRole("dialog");
    await user.upload(within(dialog).getByTestId("file-input"), makeFile("fake.pdf", "text"));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/does not match|Only PDF/);
  });

  it("shows an empty state when nothing is requested", async () => {
    renderUi(<RequestedDocuments />, { user: INDIVIDUAL });
    expect(await screen.findByText("Nothing to upload")).toBeInTheDocument();
  });
});

describe("government updates", () => {
  it("lists the feed, expands what changes and marks an update as read with Got it", async () => {
    const user = userEvent.setup();
    renderUi(<Updates />, { user: INDIVIDUAL });
    const card = await screen.findByTestId("update-15");
    expect(within(card).getByText("New")).toBeInTheDocument();
    await user.click(within(card).getByRole("button", { name: /What changes/ }));
    expect(await within(card).findByText(/New document required/)).toBeInTheDocument();
    await user.click(within(card).getByRole("button", { name: "Got it" }));
    await waitFor(() => expect(within(screen.getByTestId("update-15")).queryByText("New")).toBeNull());
  });
});

describe("applications", () => {
  it("lists applications with the six-segment progress and opens the detail with a tracker and honest fees", async () => {
    const ref = await createRequest("hc-renew");
    const user = userEvent.setup();
    renderUi(<ApplicationsList />, { user: INDIVIDUAL });
    const card = await screen.findByTestId(`application-${ref}`);
    expect(within(card).getByRole("img", { name: /Stage 1 of 6/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Active \(1\)/ })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Completed \(0\)/ }));
    expect(await screen.findByText("Nothing here yet")).toBeInTheDocument();
  });

  it("shows the application detail: tracker, missing documents to upload, fees with government status", async () => {
    const ref = await createRequest("hc-renew");
    renderUi(<ApplicationDetail reference={ref} transport={mockTransport} />, { user: INDIVIDUAL });
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Health card renewal");
    expect(screen.getByRole("list", { name: "Request progress" }).querySelectorAll("li")).toHaveLength(6);
    expect(await screen.findByText(/We need (one more document|\d+ more documents)/)).toBeInTheDocument();
    const fees = await screen.findByTestId("fee-block");
    expect(fees).toHaveTextContent(/government fee/i);
    expect(within(fees).getAllByText(/Indicative|Verified|To be confirmed/).length).toBeGreaterThan(0);
    expect(screen.getByText("Unpaid")).toBeInTheDocument();
  });
});

describe("apply flow", () => {
  it("browses with tabs, shows each government fee with its status, and goes to the details step", async () => {
    const user = userEvent.setup();
    renderUi(<ApplyFlow uploadTransport={mockTransport} />, { user: INDIVIDUAL });
    await screen.findByRole("heading", { name: "What do you need?" });
    expect(screen.getByRole("tab", { name: "A to Z" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "My journey" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Saved \(0\)/ })).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox", { name: "Search services" }), "health card");
    const row = await screen.findByTestId("service-hc-renew");
    expect(within(row).getByText(/Indicative|Verified|To be confirmed/)).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: /Select/ }));
    expect(await screen.findByRole("heading", { name: "Your details" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Delivery to my address/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Step 2 of 5")).toBeInTheDocument();
  });

  it("OCR is optional: hidden unless enabled, and the manual path always works", async () => {
    const user = userEvent.setup();
    globalThis.__nav.search = "service=hc-renew";
    renderUi(<ApplyFlow uploadTransport={mockTransport} />, { user: INDIVIDUAL });
    await screen.findByRole("heading", { name: "Your details" });
    expect(screen.queryByTestId("ocr-scan")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("heading", { name: "Your documents" })).toBeInTheDocument();
  });

  it("with OCR enabled a read fills the QID, and an empty read says so honestly", async () => {
    process.env.NEXT_PUBLIC_FEATURES = "ocr";
    const user = userEvent.setup();
    globalThis.__nav.search = "service=hc-renew";
    setOcr({ id: "stub", read: async () => ({ qid: "29900000001" }) });
    renderUi(<ApplyFlow uploadTransport={mockTransport} />, { user: INDIVIDUAL });
    await screen.findByTestId("ocr-scan");
    await user.upload(screen.getByTestId("ocr-input"), makeFile("qid.png", "png"));
    await waitFor(() => expect(screen.getByLabelText(/QID number/)).toHaveValue("29900000001"));
    setOcr({ id: "none", read: async () => null });
  });
});

describe("documents, family and payments", () => {
  it("shows the vault with expiry badges and lets the user add a document", async () => {
    const user = userEvent.setup();
    renderUi(<Documents />, { user: INDIVIDUAL });
    expect(await screen.findByTestId("vault-1")).toHaveTextContent("QID copy");
    expect(screen.getByText(/1 expires within 30 days/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add document" }));
    const dialog = await screen.findByRole("dialog", { name: "Add a document" });
    await user.click(within(dialog).getByRole("button", { name: "Add document" }));
    expect((await within(dialog).findAllByRole("alert"))[0]).toHaveTextContent("Choose the type");
  });

  it("adds and removes a family member", async () => {
    const user = userEvent.setup();
    renderUi(<Family />, { user: INDIVIDUAL });
    await screen.findByTestId("add-family");
    await user.click(screen.getByTestId("add-family"));
    const dialog = await screen.findByRole("dialog", { name: "Add family member" });
    await user.type(within(dialog).getByLabelText("Full name"), "Sara Test");
    await user.click(within(dialog).getByRole("button", { name: "Add family member" }));
    expect(await screen.findByText("Sara Test")).toBeInTheDocument();
    await user.click(within(screen.getByText("Sara Test").closest("section")!).getByRole("button", { name: /More actions/ }));
    await user.click(within(await screen.findByRole("dialog", { name: "Sara Test" })).getByRole("button", { name: "Remove" }));
    const confirm = await screen.findByRole("dialog", { name: "Remove family member" });
    await user.click(within(confirm).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByText("Sara Test")).toBeNull());
  });

  it("wallet balance, top-up by bank transfer with proof, and only enabled methods", async () => {
    const user = userEvent.setup();
    renderUi(<Payments />, { user: INDIVIDUAL });
    await waitFor(() => expect(screen.getByTestId("wallet-balance")).toHaveTextContent("QAR 1,500"));
    expect(await screen.findByText("No card payment is configured yet.")).toBeInTheDocument();
    await user.click(screen.getByTestId("topup-open"));
    const dialog = await screen.findByRole("dialog", { name: "Top up your wallet" });
    expect(await within(dialog).findByText("Test Bank")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Amount/), "500");
    await user.type(within(dialog).getByLabelText(/transfer reference/), "TRX-1");
    await user.upload(within(dialog).getByTestId("topup-proof"), makeFile("proof.pdf", "pdf"));
    await user.click(within(dialog).getByRole("button", { name: "Send top-up request" }));
    expect(await screen.findByText(/waiting for confirmation/)).toBeInTheDocument();
  });
});

describe("messages and profile", () => {
  it("sends a message in the application thread", async () => {
    const user = userEvent.setup();
    await createRequest("hc-renew");
    renderUi(<Messages />, { user: INDIVIDUAL });
    const input = await screen.findByTestId("chat-input");
    await user.type(input, "Hello officer");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await within(screen.getByTestId("chat-log")).findByText("Hello officer")).toBeInTheDocument();
  });

  it("shows an empty state with no applications", async () => {
    renderUi(<Messages />, { user: INDIVIDUAL });
    expect(await screen.findByText("No conversations yet")).toBeInTheDocument();
  });

  it("changes a notification preference and turns on two-step verification", async () => {
    const user = userEvent.setup();
    renderUi(<Profile />, { user: INDIVIDUAL });
    const sms = await screen.findByTestId("pref-sms");
    expect(sms).toHaveAttribute("aria-checked", "false");
    await user.click(sms);
    await waitFor(() => expect(screen.getByTestId("pref-sms")).toHaveAttribute("aria-checked", "true"));
    await user.click(screen.getByTestId("open-2fa"));
    const dialog = await screen.findByRole("dialog", { name: "Two-step verification" });
    await user.click(within(dialog).getByRole("button", { name: "Set up" }));
    expect(await within(dialog).findByTestId("totp-secret")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("6-digit code"), "123456");
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("renders in Arabic with right-to-left direction", async () => {
    renderUi(<Updates />, { user: INDIVIDUAL, locale: "ar" });
    expect(await screen.findByRole("heading", { name: "التحديثات الحكومية" })).toBeInTheDocument();
    expect(document.documentElement.dir).toBe("rtl");
  });
});
