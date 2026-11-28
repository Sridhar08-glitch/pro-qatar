import { beforeEach, describe, expect, it } from "vitest";
import { handleMock, issueTokens, resetMockDb, type MockRequest } from "@/mocks/backend";

const token = issueTokens(102).access;
const call = (method: string, path: string, opts: Partial<MockRequest> = {}) => handleMock({ method, path, query: new URLSearchParams(), token, ...opts });
beforeEach(() => resetMockDb());

describe("company money mock follows the contract", () => {
  it("lists the vault, radar and invoices in the API shapes", async () => {
    const docs = (await call("GET", "/documents/")).body as { results: { id: number; days_left: number | null }[] };
    expect(docs.results.length).toBeGreaterThan(0);
    const radar = (await call("GET", "/radar/")).body as { items: { document_id: number; urgency: string }[] };
    expect(radar.items[0]).toHaveProperty("renewable");
    const inv = (await call("GET", "/invoices/")).body as { results: { number: string; fee_minor: number; gov_fee_minor: number; total_minor: number }[] };
    const first = inv.results[0]!;
    expect(first.fee_minor + first.gov_fee_minor).toBeGreaterThanOrEqual(first.total_minor);
    const detail = (await call("GET", `/invoices/${first.number}/`)).body as { lines: { kind: string }[] };
    expect(detail.lines.length).toBeGreaterThan(0);
  });
  it("a top-up needs the proof file", async () => {
    const form = new FormData();
    form.append("amount_minor", "150000");
    form.append("idempotency_key", "k1");
    form.append("reference", "TR-1");
    const r = await call("POST", "/wallet/topups/", { form });
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ error: { code: "proof_required" } });
    form.append("proof", new File([new Uint8Array([37, 80, 68, 70])], "p.pdf", { type: "application/pdf" }));
    const ok = await call("POST", "/wallet/topups/", { form });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ status: "pending", amount_minor: 150000 });
  });
  it("uploading a document validates the type and the file", async () => {
    expect((await call("POST", "/documents/", { form: new FormData() })).status).toBe(400);
    const form = new FormData();
    form.append("document_type", "lease");
    form.append("files", new File([new Uint8Array([37, 80, 68, 70])], "lease.pdf", { type: "application/pdf" }));
    form.append("expiry_date", "2027-06-01");
    const r = await call("POST", "/documents/", { form });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ expiry_date: "2027-06-01", expiry_confirmed: true });
  });
  it("renew answers 409 no_renewal_service for a non-renewable item", async () => {
    const radar = (await call("GET", "/radar/")).body as { items: { document_id: number; renewable: boolean }[] };
    const no = radar.items.find((i) => !i.renewable);
    if (no) expect((await call("POST", `/expiry/${no.document_id}/renew/`)).status).toBe(409);
    const yes = radar.items.find((i) => i.renewable)!;
    expect((await call("POST", `/expiry/${yes.document_id}/renew/`)).status).toBe(201);
  });
  it("posts and lists request messages", async () => {
    const ref = Object.keys((await import("@/mocks/company")).snap.requestMessages)[0]!;
    const form = new FormData();
    form.append("body", "Hello");
    expect((await call("POST", `/requests/${ref}/messages/`, { form })).status).toBe(201);
    expect(((await call("GET", `/requests/${ref}/messages/`)).body as { body: string }[]).some((m) => m.body === "Hello")).toBe(true);
  });
});
