import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { buildCatalogue, handleMock } from "@/mocks/backend";
import { mockPublicUpdates } from "@/mocks/site";
import { tokenStore } from "@/lib/auth/token-store";
import type { BusinessProfile } from "@/lib/api/types";
import { installMockFetch, renderUi } from "@/test/utils";
import { ContactSection } from "./ContactSection";
import { EstimateSummaryLines } from "./EstimateSummary";
import { EstimatorSection } from "./EstimatorSection";
import { ServicesExplorer } from "./ServicesExplorer";
import { TrackWidget } from "./TrackWidget";
import { UpdatesSection } from "./UpdatesSection";
import { QuoteProvider } from "./quote";

const catalogue = buildCatalogue();
let restore: () => void;
beforeEach(() => {
  restore = installMockFetch();
  window.localStorage.clear();
});
afterEach(() => restore());
const wrap = (ui: ReactNode) => <QuoteProvider>{ui}</QuoteProvider>;

describe("track widget (POST /public/track/)", () => {
  it("asks for both fields before calling the API", async () => {
    const u = userEvent.setup();
    renderUi(wrap(<TrackWidget />));
    await u.click(screen.getByRole("button", { name: "Track" }));
    expect(await screen.findByText("Enter a reference such as PQ-24817.")).toBeInTheDocument();
    expect(screen.getByText("Enter at least 4 digits or your e-mail.")).toBeInTheDocument();
  });
  it("shows the stages and status of a request that matches, and an honest message when nothing matches", async () => {
    const created = await handleMock({ method: "POST", path: "/requests/", query: new URLSearchParams(), token: tokenStore.get(), json: { service: "rp-renew", delivery: { method: "courier" } } });
    const ref = (created.body as { ref: string }).ref;
    const u = userEvent.setup();
    renderUi(wrap(<TrackWidget />));
    await u.type(screen.getByLabelText("Request reference"), ref.toLowerCase());
    await u.type(screen.getByLabelText("Phone digits or e-mail"), "0001");
    await u.click(screen.getByRole("button", { name: "Track" }));
    expect(await screen.findByText(ref)).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();
    await u.clear(screen.getByLabelText("Request reference"));
    await u.type(screen.getByLabelText("Request reference"), "PQ-00000");
    await u.click(screen.getByRole("button", { name: "Track" }));
    expect(await screen.findByText("No request found")).toBeInTheDocument();
  });
});

describe("government updates", () => {
  it("lists public updates, filters by authority and opens the details with the official source", async () => {
    const u = userEvent.setup();
    renderUi(wrap(<UpdatesSection initialUpdates={mockPublicUpdates()} initialCatalogue={catalogue} />));
    expect(screen.getByText("Residence renewal needs a recent photo")).toBeInTheDocument();
    expect(screen.getByText("1 of 1 announcements")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "MOI" }));
    expect(screen.getByText("Residence renewal needs a recent photo")).toBeInTheDocument();
    await u.type(screen.getByRole("searchbox", { name: "Search updates" }), "zzzz");
    expect(await screen.findByText("No announcements match")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Clear filters" }));
    await u.click(screen.getByRole("button", { name: "Read details" }));
    const dlg = screen.getByRole("dialog", { name: "Government update" });
    expect(within(dlg).getByRole("link", { name: "Official source" })).toHaveAttribute("href", "https://example.test/circular-1");
    expect(within(dlg).getByText(/Always confirm with the authority/)).toBeInTheDocument();
  });
  it("'Check if this affects me' opens the quote form with the update in the notes and the affected service in the basket", async () => {
    const u = userEvent.setup();
    renderUi(wrap(<UpdatesSection initialUpdates={mockPublicUpdates()} initialCatalogue={catalogue} />));
    await u.click(screen.getByRole("button", { name: "Check if this affects me" }));
    const dlg = await screen.findByRole("dialog", { name: "Request a quote" });
    expect((within(dlg).getByRole("textbox", { name: /Notes/ }) as HTMLTextAreaElement).value).toContain("Residence renewal needs a recent photo");
  });
  it("shows an honest empty state when no update is public", () => {
    renderUi(wrap(<UpdatesSection initialUpdates={[]} initialCatalogue={catalogue} />));
    expect(screen.getByText("No public announcements yet")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });
});

describe("services showcase", () => {
  it("renders cards, searches, clears filters and shows the empty state", async () => {
    const u = userEvent.setup();
    renderUi(wrap(<ServicesExplorer initial={catalogue} />));
    const first = screen.getAllByRole("article");
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThanOrEqual(24);
    await u.type(screen.getByRole("searchbox", { name: "Search services" }), "zzzzqqqq");
    expect(await screen.findByText("No services match these filters")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getAllByRole("article").length).toBeGreaterThan(0);
  });
  it("shows the A to Z view with a letter jump list and saves favourites", async () => {
    const u = userEvent.setup();
    renderUi(wrap(<ServicesExplorer initial={catalogue} />));
    await u.click(screen.getByRole("button", { name: "A to Z list" }));
    expect(screen.getByRole("navigation", { name: "Jump to letter" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Cards" }));
    const save = screen.getAllByRole("button", { name: /^Save / })[0]!;
    await u.click(save);
    expect(save).toHaveAttribute("aria-pressed", "true");
    await u.click(screen.getByRole("button", { name: /^Saved/ }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });
  it("never shows an amount for a government fee that is to be confirmed, and says 'Request a quote' when our fee is not set", async () => {
    const u = userEvent.setup();
    const tbc = catalogue.services.find((s) => s.gov_fee.status === "to_confirm" && s.our_fee.amount_minor === null)!;
    renderUi(wrap(<ServicesExplorer initial={catalogue} initialFilters={{ q: tbc.name.en }} />));
    const card = screen.getAllByRole("article").find((a) => within(a).queryByRole("link", { name: tbc.name.en }))!;
    expect(within(card).getByText("Request a quote")).toBeInTheDocument();
    expect(within(card).getByText("To be confirmed")).toBeInTheDocument();
    await u.click(within(card).getByRole("button", { name: /Details/ }));
    const detail = await within(card).findByText("Required documents");
    expect(detail).toBeInTheDocument();
    expect(card.textContent).not.toMatch(/≈/);
    expect(within(card).getAllByText("To be confirmed", { selector: ".fs" }).length).toBeGreaterThan(0);
  });
  it("adds a service to the quote basket", async () => {
    const u = userEvent.setup();
    renderUi(wrap(<ServicesExplorer initial={catalogue} />));
    const add = screen.getAllByRole("button", { name: "Add to quote" })[0]!;
    await u.click(add);
    expect(add).toHaveAttribute("aria-pressed", "true");
  });
});

describe("estimator (POST /public/estimate/)", () => {
  it("builds the estimate from the API when a pack is chosen, with our fee and the government fee apart", async () => {
    const u = userEvent.setup();
    renderUi(wrap(<EstimatorSection initial={catalogue} />));
    expect(screen.getByText("Nothing selected yet")).toBeInTheDocument();
    const pack = screen.getAllByRole("button", { pressed: false }).find((b) => b.className.includes("pack-chip"))!;
    await u.click(pack);
    expect(await screen.findByText(/Government fees \(at cost\)/)).toBeInTheDocument();
    expect(screen.getByText("Our fees")).toBeInTheDocument();
  });
});

describe("estimate summary labels amounts that are not confirmed", () => {
  const base = { lines: [], fee_minor: 100_000, gov_fee_minor: 50_000, discount_minor: 0, total_minor: 150_000, currency: "QAR" as const, indicative: true, gov_fee_to_confirm: false, fee_to_confirm: false };
  it("firm numbers show a plain total", () => {
    renderUi(<EstimateSummaryLines est={base} />);
    expect(screen.getByText("Estimated total")).toBeInTheDocument();
    expect(screen.queryByText(/Some amounts are not confirmed/)).not.toBeInTheDocument();
  });
  it("a government fee to be confirmed turns the total into a minimum and says so", () => {
    renderUi(<EstimateSummaryLines est={{ ...base, gov_fee_to_confirm: true }} />);
    expect(screen.getByText("Total (partly to be confirmed)")).toBeInTheDocument();
    expect(screen.getByText(/Some amounts are not confirmed yet/)).toBeInTheDocument();
  });
  it("an unset own fee reads 'Request a quote' and never a zero price", () => {
    renderUi(<EstimateSummaryLines est={{ ...base, fee_minor: 0, fee_to_confirm: true, total_minor: 50_000 }} />);
    expect(screen.getAllByText("Request a quote").length).toBeGreaterThan(0);
  });
  it("shows savings only when the API reports a discount", () => {
    const { unmount } = renderUi(<EstimateSummaryLines est={base} />);
    expect(screen.queryByText("Savings included")).not.toBeInTheDocument();
    unmount();
    renderUi(<EstimateSummaryLines est={{ ...base, discount_minor: 5_000 }} />);
    expect(screen.getByText("Savings included")).toBeInTheDocument();
  });
});

describe("contact (POST /public/contact/)", () => {
  const business: BusinessProfile = { configured: true, name: { en: "Test", ar: "اختبار" }, phone: "+974 4000 0000", whatsapp: "+974 5000 0000", email: "support@example.test", address: { en: "Doha", ar: "الدوحة" }, opening_hours: [{ days: { en: "Sunday to Thursday", ar: "الأحد إلى الخميس" }, from: "08:00", to: "16:00" }], bank_details: null };
  it("shows the business details from the profile and WhatsApp only when configured", () => {
    renderUi(wrap(<ContactSection initialBusiness={business} />));
    expect(screen.getByRole("link", { name: "+974 4000 0000" })).toHaveAttribute("href", "tel:+97440000000");
    expect(screen.getByRole("link", { name: /Chat on WhatsApp/ })).toHaveAttribute("href", "https://wa.me/97450000000");
    expect(screen.getByText("Doha")).toBeInTheDocument();
  });
  it("shows 'not configured' instead of inventing contact details", async () => {
    const empty: BusinessProfile = { ...business, configured: false, name: null, phone: null, whatsapp: null, email: null, address: null, opening_hours: null };
    renderUi(wrap(<ContactSection initialBusiness={empty} />));
    expect(await screen.findByText("Contact details are not set up yet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /WhatsApp/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/\+974/)).not.toBeInTheDocument();
  });
  it("validates, then sends the enquiry and confirms", async () => {
    const u = userEvent.setup();
    renderUi(wrap(<ContactSection initialBusiness={business} />));
    await u.click(screen.getByRole("button", { name: "Send message" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThanOrEqual(3);
    await u.type(screen.getByLabelText(/Full name/), "Test User");
    await u.type(screen.getByLabelText(/Phone or WhatsApp/), "12");
    await u.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("Enter a valid phone number.")).toBeInTheDocument();
    await u.clear(screen.getByLabelText(/Phone or WhatsApp/));
    await u.type(screen.getByLabelText(/Phone or WhatsApp/), "+974 5500 1122");
    await u.type(screen.getByLabelText(/How can we help/), "I need a visa for a new employee.");
    await u.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(screen.getByText("Message received")).toBeInTheDocument());
  });
});
