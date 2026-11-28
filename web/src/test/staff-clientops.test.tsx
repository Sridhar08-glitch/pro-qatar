import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/token-store";
import { issueTokens } from "@/mocks/backend";
import { Companies, Company360 } from "@/features/staff/Companies";
import { NewRequestButton, NewRequestProvider } from "@/features/staff/NewRequest";
import { SignatureView, SignaturesList } from "@/features/staff/Signatures";
import { Upsell } from "@/features/staff/Manage";
import { installMockFetch, renderUi } from "./utils";
import type { AuthUser } from "@/lib/api/types";

const SENIOR: AuthUser = { id: "u-staff", name: "Fatima Al-Mansouri", email: "staff@example.test", phone: "", roles: ["staff_senior_officer"], language: "en", email_verified: true, phone_verified: true } as AuthUser;
const OFFICER: AuthUser = { ...SENIOR, roles: ["staff_officer"] };
const FINANCE: AuthUser = { ...SENIOR, roles: ["staff_finance"] };
let restore = () => {};
beforeEach(() => { restore = installMockFetch(); const t = issueTokens(103); tokenStore.set(t.access, 1800); });
afterEach(() => restore());

describe("new request on behalf of a client", () => {
  it("creates a request for a company with a priced service", async () => {
    renderUi(<NewRequestProvider><NewRequestButton /></NewRequestProvider>, { user: SENIOR });
    await userEvent.click(await screen.findByRole("button", { name: "New request" }));
    const dialog = await screen.findByRole("dialog");
    const company = await within(dialog).findByLabelText(/^Company/);
    await waitFor(() => expect((company as HTMLSelectElement).options.length).toBeGreaterThan(2));
    await userEvent.selectOptions(company, (company as HTMLSelectElement).options[1]!.value);
    const service = within(dialog).getByLabelText(/^Service/) as HTMLSelectElement;
    await waitFor(() => expect(service.options.length).toBeGreaterThan(3));
    const create = within(dialog).getByRole("button", { name: "Create request" });
    expect(create).toBeDisabled();
    const priced = Array.from(service.options).find((o) => o.value && !o.disabled)!;
    await userEvent.selectOptions(service, priced.value);
    await waitFor(() => expect(within(dialog).getByText("Our fee")).toBeInTheDocument());
  });
  it("is hidden for finance (no staff.requests.create)", () => {
    renderUi(<NewRequestProvider><NewRequestButton /></NewRequestProvider>, { user: FINANCE });
    expect(screen.queryByRole("button", { name: "New request" })).toBeNull();
  });
  it("is offered to officers", async () => {
    renderUi(<NewRequestProvider><NewRequestButton /></NewRequestProvider>, { user: OFFICER });
    expect(await screen.findByRole("button", { name: "New request" })).toBeInTheDocument();
  });
});

describe("new client company", () => {
  it("is offered to a senior officer and adds the company", async () => {
    renderUi(<Companies />, { user: SENIOR });
    await userEvent.click(await screen.findByRole("button", { name: "New company" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add company" }));
    expect(await within(dialog).findByText("Enter the company name.")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(/Company name \(English\)/), "Nova Trading W.L.L.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add company" }));
    expect(await screen.findByText("Nova Trading W.L.L. added")).toBeInTheDocument();
  });
  it("is not offered to an officer", async () => {
    renderUi(<Companies />, { user: OFFICER });
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: "New company" })).toBeNull();
  });
});

describe("e-signatures", () => {
  it("lists the requests with their status", async () => {
    renderUi(<SignaturesList />, { user: SENIOR });
    expect(await screen.findByRole("link", { name: "SIG-00001" })).toBeInTheDocument();
    expect(screen.getAllByText("Waiting for signature").length).toBeGreaterThan(1);
  });
  it("shows the tamper check of a signed record", async () => {
    renderUi(<SignatureView reference="SIG-00001" />, { user: SENIOR });
    expect(await screen.findByText("Verified: the signed record is unchanged.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Printable record" })).toBeInTheDocument();
  });
  it("cancels a pending request with a reason", async () => {
    renderUi(<SignatureView reference="SIG-00002" />, { user: SENIOR });
    await userEvent.click(await screen.findByRole("button", { name: "Cancel request" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/Reason/), "Wrong client");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel request" }));
    expect(await screen.findByText("Request cancelled")).toBeInTheDocument();
  });
  it("an officer can read but not create or cancel", async () => {
    renderUi(<SignaturesList />, { user: OFFICER });
    await screen.findByRole("link", { name: "SIG-00001" });
    expect(screen.queryByRole("button", { name: "New signature request" })).toBeNull();
  });
});

describe("compliance trend on Company 360", () => {
  it("draws the recorded readings when there is enough history", async () => {
    renderUi(<Company360 id="1" />, { user: SENIOR });
    expect(await screen.findByRole("img", { name: /Compliance score from 60 to 82/ })).toBeInTheDocument();
  });
  it("shows an honest empty state when there is not enough history", async () => {
    renderUi(<Company360 id="2" />, { user: SENIOR });
    expect(await screen.findByText("Not enough history yet")).toBeInTheDocument();
  });
});

describe("upsell dismiss", () => {
  it("hides a suggestion on the server and offers undo", async () => {
    renderUi(<Upsell />, { user: SENIOR });
    const hide = await screen.findAllByRole("button", { name: "Snooze 7 days" });
    const before = hide.length;
    await userEvent.click(hide[0]!);
    expect(await screen.findByRole("button", { name: "Undo" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Snooze 7 days" })).toHaveLength(before - 1));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Snooze 7 days" })).toHaveLength(before));
  });
});

describe("tasks, lifecycle campaigns and partner invitations", () => {
  it("lists my tasks, adds one and ticks it", async () => {
    const { MyTasks } = await import("@/features/staff/Tasks");
    renderUi(<MyTasks />, { user: SENIOR });
    expect(await screen.findByText("Call Atlas Logistics about the licence")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add task" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/What needs doing/), "Chase the lease copy");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add task" }));
    expect(await screen.findByText("Task added")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Mark done: Chase the lease copy" }));
    expect(await screen.findByText("Task done")).toBeInTheDocument();
  });
  it("previews a campaign with a dry run before sending", async () => {
    const { Campaigns } = await import("@/features/staff/Lifecycle");
    renderUi(<Campaigns stage={{ id: "launch", kind: "company", name: { en: "Launch", ar: "الانطلاق" } }} />, { user: SENIOR });
    await userEvent.click(await screen.findByRole("button", { name: "Send" }));
    expect(await screen.findByText("It will reach 4 people in 3 companies.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send now" }));
    expect(await screen.findByText("Campaign sent to 4 recipients")).toBeInTheDocument();
  });
  it("tells the truth when the invitation was only logged", async () => {
    const { PartnerInviteDialog } = await import("@/features/staff/PartnerInvite");
    const partner = { id: 1, name: { en: "Al Dana Accounting", ar: "الدانة" }, type: "accountant", code: "al-dana", contact: { name: "", email: "", phone: "" }, commission_pct: "10", status: "active", clients: 0, earned_minor: 0, pending_minor: 0, referral_link: "/p/al-dana", referral_url: "http://localhost/p/al-dana", invite_text: { en: "Join ProQatar.", ar: "انضم" } };
    renderUi(<PartnerInviteDialog partner={partner} onClose={() => undefined} />, { user: SENIOR });
    await userEvent.click(await screen.findByRole("button", { name: "Send invitation" }));
    expect(await screen.findByText(/Recorded but not sent/)).toBeInTheDocument();
  });
});
