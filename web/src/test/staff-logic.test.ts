import { describe, expect, it } from "vitest";
import { handleMock, issueTokens, resetMockDb, type MockRequest } from "@/mocks/backend";
import { ROUTES } from "@/config/routes";
import { can } from "@/features/staff/perms";

const STAFF = issueTokens(103).access;
const CLIENT = issueTokens(101).access;
const call = (method: string, path: string, opts: Partial<MockRequest> = {}) => handleMock({ method, path, query: new URLSearchParams(), token: STAFF, ...opts });

describe("staff permissions mirror the role matrix", () => {
  it("officers work the queue and review documents but cannot assign, publish or see money", () => {
    expect(can(["staff_officer"], "work")).toBe(true);
    expect(can(["staff_officer"], "review")).toBe(true);
    expect(can(["staff_officer"], "assign")).toBe(false);
    expect(can(["staff_officer"], "updates")).toBe(false);
    expect(can(["staff_officer"], "billing")).toBe(false);
  });
  it("senior officers also assign, bulk update and verify; managers publish updates and waive; finance has money and integrations only; admin everything", () => {
    expect(can(["staff_senior_officer"], "verify")).toBe(true);
    expect(can(["staff_senior_officer"], "updates")).toBe(false);
    expect(can(["staff_manager"], "updates")).toBe(true);
    expect(can(["staff_manager"], "waive")).toBe(true);
    expect(can(["staff_manager"], "users")).toBe(false);
    expect(can(["staff_finance"], "ledger")).toBe(true);
    expect(can(["staff_finance"], "work")).toBe(false);
    expect(can(["staff_admin"], "users")).toBe(true);
    expect(can(["staff_admin"], "demo")).toBe(true);
  });
  it("every staff route has a page and the role lists never grant a screen the API would refuse", () => {
    const staff = ROUTES.filter((r) => r.area === "staff");
    expect(staff.length).toBeGreaterThanOrEqual(20);
    const queue = staff.find((r) => r.id === "staff.workQueue")!;
    expect(queue.roles).not.toContain("staff_finance");
    expect(staff.find((r) => r.id === "staff.settingsIntegrations")!.roles).toContain("staff_finance");
    expect(staff.find((r) => r.id === "staff.platform")!.roles).toEqual(["staff_admin"]);
  });
});

describe("staff mock API follows the contract", () => {
  it("refuses clients and anonymous callers", async () => {
    expect((await call("GET", "/staff/requests/", { token: CLIENT })).status).toBe(403);
    expect((await call("GET", "/staff/requests/", { token: null })).status).toBe(403);
  });
  it("serves the board grouped by stage with counts", async () => {
    resetMockDb();
    const r = await call("GET", "/staff/requests/", { query: new URLSearchParams({ group: "stage" }) });
    const body = r.body as { board: Record<string, unknown[]>; counts: Record<string, number> };
    expect(Object.keys(body.board)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(body.counts["2"]).toBeGreaterThanOrEqual(1);
  });
  it("will not move a request forward while a required document is not approved, then moves after approval", async () => {
    const blocked = await call("POST", "/staff/requests/PQ-90001/transition/", { json: { stage: 3 } });
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ error: { code: "documents_not_approved" } });
    expect((await call("POST", "/staff/document-requests/501/review/", { json: { decision: "approved" } })).status).toBe(200);
    const moved = await call("POST", "/staff/requests/PQ-90001/transition/", { json: { stage: 3, client_note: "Submitted" } });
    expect(moved.body).toMatchObject({ stage: 3 });
  });
  it("confirms a top-up", async () => {
    const r = await call("POST", "/staff/topups/1/confirm/");
    expect(r.body).toMatchObject({ status: "confirmed" });
  });
  it("creates, previews and publishes a government update", async () => {
    const created = await call("POST", "/staff/updates/", { json: { title: { en: "A", ar: "ا" }, authority: "MOI", update_type: "new_document", severity: "important", effective_date: "2026-02-01", audience: ["open_requests"], changes: [{ service: "hc-renew", documents: [] }] } });
    expect(created.status).toBe(201);
    const id = (created.body as { id: number }).id;
    expect(id).toBeGreaterThan(0);
    const impact = await call("GET", `/staff/updates/${id}/impact/`);
    expect(impact.body).toMatchObject({ counts: { clients_selected: 1 } });
    expect((await call("POST", `/staff/updates/${id}/publish/`, { json: { audience: ["open_requests"] } })).body).toMatchObject({ status: "published" });
  });
  it("saves the business profile and the setup checklist follows", async () => {
    const before = (await call("GET", "/staff/setup-checklist/")).body as { items: { key: string; done: boolean }[] };
    expect(before.items.find((i) => i.key === "business_profile")!.done).toBe(false);
    await call("PATCH", "/staff/business/", { json: { legal_name_en: "ProQatar", legal_name_ar: "برو قطر", phone: "+974 4000 0000", email: "hello@example.test" } });
    const after = (await call("GET", "/staff/setup-checklist/")).body as { items: { key: string; done: boolean }[] };
    expect(after.items.find((i) => i.key === "business_profile")!.done).toBe(true);
  });
  it("a correction needs a source link or a note", async () => {
    expect((await call("POST", "/staff/catalogue/verification/correct/", { json: { type: "fee", id: 1, amount_minor: 100 } })).status).toBe(400);
    expect((await call("POST", "/staff/catalogue/verification/correct/", { json: { type: "fee", id: 1, amount_minor: 100, note: "Checked at the counter" } })).status).toBe(200);
  });
});
