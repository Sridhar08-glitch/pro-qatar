import { beforeEach, describe, expect, it } from "vitest";
import { resetTrustMock } from "@/mocks/company-trust";
import { handleMock, issueTokens, resetMockDb, type MockRequest } from "@/mocks/backend";

const token = issueTokens(102).access;
const call = (method: string, path: string, opts: Partial<MockRequest> = {}) => handleMock({ method, path, query: new URLSearchParams(), token, ...opts });
beforeEach(() => {
  resetMockDb();
  resetTrustMock();
});

type Sig = { ref: string; status: string; content_sha256: string; can_sign: boolean };
const sign = (ref: string, hash: string, extra: Record<string, unknown> = {}) =>
  call("POST", `/signatures/${ref}/sign/`, { json: { method: "typed", typed_name: "Hamad Al-Kuwari", signer_name: "Hamad Al-Kuwari", id_type: "qid", id_number: "29850000001", accept: true, document_hash: hash, ...extra } });

describe("company trust mock follows the contract (17.3 to 17.5)", () => {
  it("owner sees the signature requests with can_sign, requests a new one idempotently", async () => {
    const list = (await call("GET", "/signatures/")).body as { results: Sig[] };
    expect(list.results[0]).toMatchObject({ ref: "SIG-00001", status: "pending", can_sign: true });
    expect(list.results[0]).not.toHaveProperty("body");
    const a = await call("POST", "/signatures/", { json: { kind: "authorisation" } });
    expect(a.status).toBe(201);
    const b = await call("POST", "/signatures/", { json: { kind: "authorisation" } });
    expect(b.status).toBe(200);
    expect((await call("POST", "/signatures/", { json: { kind: "other" } })).status).toBe(400);
  });
  it("signing checks the identity, the accept box and the document hash, then records the signature", async () => {
    const detail = (await call("GET", "/signatures/SIG-00001/")).body as Sig & { body: { en: string } };
    expect(detail.body.en).toContain("authorises ProQatar");
    const badQid = await sign("SIG-00001", detail.content_sha256, { id_number: "123" });
    expect(badQid.status).toBe(400);
    expect(badQid.body).toMatchObject({ error: { code: "validation_error", fields: { id_number: expect.any(Array) } } });
    expect((await sign("SIG-00001", detail.content_sha256, { accept: false })).status).toBe(400);
    expect(await sign("SIG-00001", "0".repeat(64))).toMatchObject({ status: 409, body: { error: { code: "document_changed" } } });
    const ok = await sign("SIG-00001", detail.content_sha256);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status: "signed", method: "typed", signer: { id_type: "qid" } });
    expect(await sign("SIG-00001", detail.content_sha256)).toMatchObject({ status: 409, body: { error: { code: "already_signed" } } });
    const signed = (await call("GET", "/signatures/SIG-00001/")).body as { evidence: { verification: { valid: boolean } } };
    expect(signed.evidence.verification.valid).toBe(true);
    expect((await call("GET", "/signatures/SIG-00001/certificate/")).status).toBe(200);
  });
  it("a drawn signature must be a PNG data URL; decline closes the request", async () => {
    const d = (await call("GET", "/signatures/SIG-00001/")).body as Sig;
    expect((await sign("SIG-00001", d.content_sha256, { method: "drawn", signature: "nope" })).status).toBe(400);
    expect((await sign("SIG-00001", d.content_sha256, { method: "drawn", signature: "data:image/png;base64,AAAA" })).status).toBe(200);
    await call("POST", "/signatures/", { json: { kind: "authorisation" } });
    const list = (await call("GET", "/signatures/")).body as { results: Sig[] };
    const open = list.results.find((s) => s.status === "pending")!;
    const dec = await call("POST", `/signatures/${open.ref}/decline/`, { json: { reason: "Not now" } });
    expect(dec.body).toMatchObject({ status: "declined", decided_reason: "Not now" });
    expect((await call("GET", "/signatures/SIG-99999/")).status).toBe(404);
  });
  it("reminders: default, own setting, reset, list, and remind-now once per hour", async () => {
    const def = (await call("GET", "/documents/5/reminder/")).body as { source: string; lead_days: number[] };
    expect(def).toMatchObject({ source: "account", lead_days: [90, 60, 30, 7] });
    expect((await call("PUT", "/documents/5/reminder/", { json: { lead_days: [45] } })).status).toBe(400);
    const own = (await call("PUT", "/documents/5/reminder/", { json: { enabled: true, lead_days: [30, 7] } })).body as { source: string; own: boolean; lead_days: number[] };
    expect(own).toMatchObject({ source: "document", own: true, lead_days: [30, 7] });
    const list = (await call("GET", "/reminders/")).body as { count: number; results: { target: { type: string; id: number } }[] };
    expect(list.count).toBe(1);
    expect(list.results[0]!.target).toEqual({ type: "document", id: 5 });
    expect((await call("DELETE", "/documents/5/reminder/")).status).toBe(204);
    expect(((await call("GET", "/reminders/")).body as { count: number }).count).toBe(0);
    expect((await call("POST", "/documents/5/remind/")).body).toMatchObject({ sent: 1, already_sent_recently: false });
    expect((await call("POST", "/documents/5/remind/")).body).toMatchObject({ sent: 0, already_sent_recently: true });
    expect(((await call("PUT", "/employees/3/reminder/", { json: { enabled: false } })).body as { enabled: boolean }).enabled).toBe(false);
  });
  it("score history answers recorded points and the update dismiss round trip works", async () => {
    const h = (await call("GET", "/compliance/history/", { query: new URLSearchParams("days=90") })).body as { enough_history: boolean; points: { score: number }[] };
    expect(h.enough_history).toBe(true);
    expect(h.points.length).toBeGreaterThan(1);
    const feed = (await call("GET", "/updates/")).body as { results: { id: number; dismissed: boolean }[] };
    expect(feed.results.length).toBeGreaterThan(0);
    const id = feed.results[0]!.id;
    expect((await call("POST", `/updates/${id}/dismiss/`)).body).toMatchObject({ dismissed: true, notice_id: id });
    expect(((await call("GET", "/updates/")).body as { results: { id: number }[] }).results.some((u) => u.id === id)).toBe(false);
    expect(((await call("GET", "/updates/", { query: new URLSearchParams("dismissed=1") })).body as { results: { id: number }[] }).results.some((u) => u.id === id)).toBe(true);
    expect((await call("DELETE", `/updates/${id}/dismiss/`)).body).toMatchObject({ dismissed: false });
  });
});
