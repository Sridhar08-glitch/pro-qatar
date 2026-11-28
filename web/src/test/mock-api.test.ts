import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleMock, issueTokens, resetMockDb, type MockRequest } from "@/mocks/backend";
import { makeFile } from "./utils";
import type { DocumentSlot, Invoice, PaymentResult, ServiceRequest } from "@/lib/api/types";

const IND = 101;
const tokenFor = (id: number) => issueTokens(id).access;
const call = (method: string, path: string, opts: Partial<MockRequest> = {}) => handleMock({ method, path, query: new URLSearchParams(), token: null, ...opts });

beforeEach(() => resetMockDb());
afterEach(() => resetMockDb());

describe("mock API follows the contract", () => {
  it("returns { error: { code, message, fields } } with 401 when not signed in", async () => {
    const r = await call("GET", "/requests/");
    expect(r.status).toBe(401);
    expect(r.body).toMatchObject({ error: { code: "not_authenticated" } });
  });
  it("maps validation problems to fields", async () => {
    const r = await call("POST", "/auth/register/individual/", { json: { full_name: "", email: "bad", password: "short" } });
    expect(r.status).toBe(400);
    const body = r.body as { error: { code: string; fields: Record<string, string[]> } };
    expect(body.error.code).toBe("validation_error");
    expect(Object.keys(body.error.fields).sort()).toEqual(["email", "full_name", "password"]);
  });
  it("serves system status, business profile (bank only when signed in) and the catalogue endpoints", async () => {
    expect((await call("GET", "/system/status/")).body).toMatchObject({ demo_mode: true });
    expect((await call("GET", "/public/business/")).body).not.toHaveProperty("bank");
    expect((await call("GET", "/public/business/", { token: tokenFor(IND) })).body).toHaveProperty("bank");
    const svc = (await call("GET", "/catalogue/services/", { query: new URLSearchParams({ audience: "pe" }) })).body as { count: number; results: { pe: boolean; our_fee: unknown; gov_fee: unknown; days: unknown }[] };
    expect(svc.count).toBeGreaterThan(5);
    expect(svc.results.every((s) => s.pe && s.our_fee && s.gov_fee && s.days)).toBe(true);
  });
});

describe("auth (contract section 3)", () => {
  it("signs in with the live payload, refuses bad passwords and asks for the code when required", async () => {
    expect((await call("POST", "/auth/login/", { json: { identifier: "noura@example.test", password: "x" } })).status).toBe(401);
    const ok = await call("POST", "/auth/login/", { json: { identifier: "noura@example.test", password: "Demo#2026" } });
    expect(ok.body).toMatchObject({ mfa_required: false, user: { kind: "client", individual: { id: 1 } } });
    const otp = await call("POST", "/auth/login/", { json: { identifier: "otp@example.test", password: "Demo#2026" } });
    expect(otp.body).toMatchObject({ mfa_required: true, methods: ["otp"] });
    const bad = await call("POST", "/auth/login/verify/", { json: { challenge: "ch.104", code: "000000", method: "otp" } });
    expect(bad.status).toBe(400);
    const good = await call("POST", "/auth/login/verify/", { json: { challenge: "ch.104", code: "123456", method: "otp" } });
    expect(good.status).toBe(200);
  });
  it("refreshes through /auth/token/refresh/", async () => {
    const r = await call("POST", "/auth/token/refresh/", { json: { refresh: issueTokens(IND).refresh } });
    expect(r.body).toHaveProperty("access");
  });
});

async function createRequest(service = "hc-renew", token = tokenFor(IND)): Promise<ServiceRequest> {
  const r = await call("POST", "/requests/", { token, json: { service, delivery: { method: "pickup" } } });
  expect(r.status).toBe(201);
  return r.body as ServiceRequest;
}
const upload = (slot: DocumentSlot, file: File, token = tokenFor(IND)) => {
  const form = new FormData();
  form.append("files", file);
  return call("POST", `/document-requests/${slot.id}/upload/`, { token, form });
};

describe("requests, documents and payments", () => {
  it("creates a request in the contract shape: ref, six stages, fees, approval, slots and one invoice", async () => {
    const req = await createRequest();
    expect(req.ref).toMatch(/^PQ-\d+$/);
    expect(req.stage).toBe(1);
    expect(req.stages).toHaveLength(6);
    expect(req.status).toBe("needs-docs");
    expect(req.fees).toMatchObject({ currency: "QAR", gov_fee_at_cost: true });
    expect(req.approval.status).toBe("none");
    expect(req.documents!.length).toBeGreaterThan(0);
    expect(req.open_documents).toBe(req.documents!.length);
    expect(req.invoices).toHaveLength(1);
  });
  it("answers quote_required for a service without our own fee and service_not_for_audience for company services", async () => {
    const cat = (await call("GET", "/catalogue/services/")).body as { results: { id: string; pe: boolean; our_fee: { quote_required: boolean } }[] };
    const quote = cat.results.find((s) => s.pe && s.our_fee.quote_required)!;
    expect((await call("POST", "/requests/", { token: tokenFor(IND), json: { service: quote.id } })).body).toMatchObject({ error: { code: "quote_required" } });
    const co = cat.results.find((s) => !s.pe && !s.our_fee.quote_required)!;
    expect((await call("POST", "/requests/", { token: tokenFor(IND), json: { service: co.id } })).body).toMatchObject({ error: { code: "service_not_for_audience" } });
  });
  it("validates uploads by real content and returns the updated slot", async () => {
    const req = await createRequest();
    const slot = req.documents![0]!;
    const bad = await upload(slot, makeFile("fake.pdf", "text"));
    expect(bad.status).toBe(415);
    expect(bad.body).toMatchObject({ error: { code: "file_type_not_allowed" } });
    const good = await upload(slot, makeFile("ok.pdf", "pdf"));
    expect(good.status).toBe(200);
    const updated = good.body as DocumentSlot;
    expect(updated.status).toBe("uploaded");
    expect(updated.current_file).toMatchObject({ name: "ok.pdf", version: 1, content_type: "application/pdf" });
    const after = (await call("GET", `/requests/${req.ref}/`, { token: tokenFor(IND) })).body as ServiceRequest;
    expect(after.documents![0]!.status).toBe("uploaded");
  });
  it("keeps tenants apart: another user gets 404 for a request and its slot", async () => {
    const req = await createRequest();
    expect((await call("GET", `/requests/${req.ref}/`, { token: tokenFor(104) })).status).toBe(404);
    expect((await upload(req.documents![0]!, makeFile("a.pdf"), tokenFor(104))).status).toBe(404);
  });
  it("pays by wallet once: the same idempotency key does not charge twice", async () => {
    const req = await createRequest();
    const no = req.invoices![0]!.number;
    const wallet = async () => ((await call("GET", "/wallet/", { token: tokenFor(IND) })).body as { balance_minor: number }).balance_minor;
    const before = await wallet();
    const first = await call("POST", `/invoices/${no}/pay/`, { token: tokenFor(IND), json: { method: "wallet", idempotency_key: "key-1" } });
    expect((first.body as PaymentResult).invoice.status).toBe("paid");
    const again = await call("POST", `/invoices/${no}/pay/`, { token: tokenFor(IND), json: { method: "wallet", idempotency_key: "key-1" } });
    expect(again.status).toBe(200);
    expect(before - (await wallet())).toBe(req.fees.total_minor);
  });
  it("refuses a wallet payment that is too low with 402 insufficient_balance", async () => {
    const req = await createRequest("hc-renew", tokenFor(104));
    const low = await call("POST", `/invoices/${req.invoices![0]!.number}/pay/`, { token: tokenFor(104), json: { method: "wallet", idempotency_key: "k2" } });
    expect(low.status).toBe(402);
    expect(low.body).toMatchObject({ error: { code: "insufficient_balance" } });
  });
  it("bank transfer needs a reference and a proof file and stays pending", async () => {
    const req = await createRequest();
    const no = req.invoices![0]!.number;
    const noProof = new FormData();
    noProof.append("method", "bank_transfer");
    noProof.append("idempotency_key", "k3");
    noProof.append("reference", "TRX1");
    expect((await call("POST", `/invoices/${no}/pay/`, { token: tokenFor(IND), form: noProof })).body).toMatchObject({ error: { code: "proof_required" } });
    const form = new FormData();
    form.append("method", "bank_transfer");
    form.append("idempotency_key", "k4");
    form.append("reference", "TRX1");
    form.append("proof", makeFile("p.pdf"));
    const r = await call("POST", `/invoices/${no}/pay/`, { token: tokenFor(IND), form });
    expect(r.status).toBe(201);
    expect((r.body as PaymentResult).payment.status).toBe("pending");
    expect(((await call("GET", `/invoices/${no}/`, { token: tokenFor(IND) })).body as Invoice).status).toBe("unpaid");
  });
  it("lists only the enabled payment methods", async () => {
    const r = (await call("GET", "/integrations/payment-methods/", { token: tokenFor(IND) })).body as { methods: string[]; card_configured: boolean };
    expect(r.methods).toEqual(["wallet", "bank_transfer"]);
    expect(r.card_configured).toBe(false);
  });
  it("tracks a request publicly by reference and phone digits (POST)", async () => {
    const req = await createRequest();
    const ok = await call("POST", "/public/track/", { json: { reference: req.ref, contact: "0001" } });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ reference: req.ref, stages: expect.any(Array) });
    expect((await call("POST", "/public/track/", { json: { reference: "PQ-1", contact: "0001" } })).status).toBe(404);
  });
  it("staff see every request, clients cannot use the staff endpoints", async () => {
    await createRequest();
    // the staff mock carries its own requests too, so require at least the one this test created
    expect(((await call("GET", "/staff/requests/", { token: tokenFor(103) })).body as { count: number }).count).toBeGreaterThanOrEqual(1);
    expect((await call("GET", "/staff/requests/", { token: tokenFor(IND) })).status).toBe(403);
  });
});
