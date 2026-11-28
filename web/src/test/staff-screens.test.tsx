import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { tokenStore } from "@/lib/auth/token-store";
import { issueTokens } from "@/mocks/backend";
import { WorkQueue } from "@/features/staff/WorkQueue";
import { DocumentsReview } from "@/features/staff/DocReview";
import { Overview, SetupChecklist } from "@/features/staff/Overview";
import { Platform } from "@/features/staff/Platform";
import { UpdatesList } from "@/features/staff/Updates";
import { installMockFetch, renderUi } from "./utils";
import type { AuthUser } from "@/lib/api/types";

const STAFF_USER: AuthUser = { id: "u-staff", name: "Fatima Al-Mansouri", email: "staff@example.test", phone: "", roles: ["staff_senior_officer"], language: "en", email_verified: true, phone_verified: true };
const MANAGER: AuthUser = { ...STAFF_USER, roles: ["staff_manager"] };
const ADMIN: AuthUser = { ...STAFF_USER, roles: ["staff_admin"] };
let restore = () => {};
beforeEach(() => { restore = installMockFetch(); const t = issueTokens(103); tokenStore.set(t.access, 1800); });
afterEach(() => restore());

async function violations(container: HTMLElement) {
  const res = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

describe("staff work queue", () => {
  it("shows the six stage columns with real cards and filters", async () => {
    renderUi(<WorkQueue />, { user: STAFF_USER });
    expect(await screen.findByTestId("card-PQ-90001")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(6);
    expect(screen.getByRole("searchbox", { name: "Search" })).toBeInTheDocument();
  });
  it("moves a card by drag and drop and tells the officer when documents are not approved", async () => {
    renderUi(<WorkQueue />, { user: STAFF_USER });
    const card = await screen.findByTestId("card-PQ-90001");
    const col = screen.getAllByRole("listitem")[2]!;
    const dt = { data: {} as Record<string, string>, setData(k: string, v: string) { this.data[k] = v; }, getData(k: string) { return this.data[k]; }, effectAllowed: "move" };
    fireEvent.dragStart(card, { dataTransfer: dt });
    fireEvent.dragOver(col, { dataTransfer: dt });
    fireEvent.drop(col, { dataTransfer: dt });
    expect(await screen.findByText("That did not work")).toBeInTheDocument();
  });
  it("has no axe violations in English and Arabic", async () => {
    const en = renderUi(<WorkQueue />, { user: STAFF_USER });
    await screen.findByTestId("card-PQ-90001");
    expect(await violations(en.container)).toEqual([]);
    en.unmount();
    const ar = renderUi(<WorkQueue />, { user: STAFF_USER, locale: "ar" });
    await waitFor(() => expect(ar.container.querySelector("[data-testid='card-PQ-90001']")).not.toBeNull());
    expect(await violations(ar.container)).toEqual([]);
  });
});

describe("documents review", () => {
  it("lists uploaded documents and approves one", async () => {
    renderUi(<DocumentsReview />, { user: STAFF_USER });
    const approve = await screen.findAllByRole("button", { name: "Approve" });
    await userEvent.click(approve[0]!);
    expect(await screen.findByText("Document approved")).toBeInTheDocument();
  });
});

describe("setup checklist and overview", () => {
  it("shows what is still missing with a link to fix it", async () => {
    renderUi(<SetupChecklist />, { user: ADMIN });
    const items = await screen.findByTestId("setup-items");
    expect(items.textContent).toContain("Business profile");
    expect(screen.getAllByRole("link", { name: "Fix" }).length).toBeGreaterThan(0);
  });
  it("overview renders for a senior officer without errors", async () => {
    const { container } = renderUi(<Overview />, { user: STAFF_USER });
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(await violations(container)).toEqual([]);
  });
});

describe("government updates and platform", () => {
  it("lists the updates and offers the create action to managers", async () => {
    renderUi(<UpdatesList />, { user: MANAGER });
    expect(await screen.findByText("Photo now required for residence renewal")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /New update/ }).length).toBeGreaterThan(0);
  });
  it("demo data purge needs the typed confirmation", async () => {
    renderUi(<Platform />, { user: ADMIN });
    await userEvent.click(await screen.findByRole("button", { name: "Purge demo data" }));
    const confirm = await screen.findAllByRole("button", { name: "Purge demo data" });
    expect(confirm[confirm.length - 1]).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Type PURGE to confirm"), "PURGE");
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Purge demo data" }).pop()).toBeEnabled());
  });
});
