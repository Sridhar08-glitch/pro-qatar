import { clone, fail, ok, pageOf, snap, type CompanyHandler } from "./company";

/**
 * Mock handlers of the company trust part: e-signature requests (API_CONTRACT 17.3), reminders and remind-now (17.4), score history (17.5).
 * Shapes equal the contract; writes mutate an in-memory copy.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
const SHA = (n: number) => String(n).padStart(2, "0").repeat(32);
const body = (name: string) => ({
  en: `${name} authorises ProQatar and its PRO officers to submit applications and collect documents on its behalf with the relevant authorities, for the services requested through this account.`,
  ar: `تفوّض ${name} برو قطر ومعقّبيها بتقديم الطلبات واستلام المستندات نيابةً عنها لدى الجهات المختصة، للخدمات المطلوبة عبر هذا الحساب.`,
});
const fresh = () => ({
  seq: 1,
  signatures: [
    {
      ref: "SIG-00001",
      kind: "poa",
      status: "pending",
      owner: { type: "company", id: 1, name: "Demo Trading W.L.L." },
      title: { en: "Power of attorney to ProQatar", ar: "وكالة لبرو قطر" },
      requested_at: "2026-11-20T08:00:00Z",
      expires_at: "2026-12-04T08:00:00Z",
      requested_by: { id: 5, name: "Fatima Staff", staff: true },
      designated_signer: null,
      content_sha256: SHA(17),
      valid_months: 12,
      signed_at: null,
      valid_until: null,
      signer: null,
      method: null,
      record_sha256: null,
      decided_reason: null,
      decided_at: null,
      body: body("Demo Trading W.L.L."),
    },
  ] as any[],
  reminders: {} as Record<string, { enabled: boolean; lead_days: number[]; updated_at: string }>,
  remindedAt: {} as Record<number, number>,
});
let state = fresh();
/** Tests start from the seeded state. */
export function resetTrustMock(): void {
  state = fresh();
}
const ACCOUNT = [90, 60, 30, 7];
const roleOf = (me: any): string => me?.memberships?.[0]?.role ?? "";
const mayView = (r: string) => ["owner", "admin", "hr", "manager"].includes(r);
const maySign = (r: string) => r === "owner" || r === "admin";
const view = (s: any, role: string, detail = false) => {
  const out: any = { ...clone(s), can_sign: s.status === "pending" && maySign(role) };
  if (!detail) delete out.body;
  if (detail && s.status === "signed") out.evidence = { signer_ip: "127.0.0.1", signer_user_agent: "mock", signature_text: s.method === "typed" ? s.signer.name : null, seal: "ab".repeat(32), verification: { valid: true, checks: { content: true, record: true, seal: true, signature_image: true } } };
  return out;
};
const setting = (type: string, id: number, extra: Record<string, unknown> = {}) => {
  const own = state.reminders[`${type}:${id}`];
  const enabled = own ? own.enabled : true;
  const lead = own && own.lead_days.length ? own.lead_days : ACCOUNT;
  return {
    target: { type, id },
    enabled,
    lead_days: lead,
    own: !!own,
    own_lead_days: own?.lead_days ?? [],
    source: own ? type : "account",
    account_lead_days: ACCOUNT,
    available_lead_days: ACCOUNT,
    updated_at: own?.updated_at ?? null,
    next_reminder: enabled ? { days_before: lead[0], date: "2027-01-15" } : null,
    ...extra,
  };
};

export const handle: CompanyHandler = async (req, path, me) => {
  const m = req.method;
  const role = roleOf(me);
  // ----- signatures
  if (path === "/signatures" && m === "GET") {
    if (!mayView(role)) return ok(pageOf([]));
    const st = req.query.get("status");
    const rows = state.signatures.filter((s) => !st || st.split(",").includes(s.status));
    return ok(pageOf(rows.map((s) => view(s, role))));
  }
  if (path === "/signatures" && m === "POST") {
    if (!maySign(role)) return fail(403, "forbidden", "You do not have permission to do this.");
    const kind = String((req.json as any)?.kind ?? "");
    if (kind !== "poa" && kind !== "authorisation") return fail(400, "validation_error", "Some fields are not valid.", { kind: ["Choose poa or authorisation."] });
    const open = state.signatures.find((s) => s.kind === kind && s.status === "pending");
    if (open) return ok(view(open, role, true), 200);
    const n = state.signatures.length + 1;
    const s = {
      ref: `SIG-${String(n).padStart(5, "0")}`, kind, status: "pending", owner: { type: "company", id: 1, name: "Demo Trading W.L.L." },
      title: kind === "poa" ? { en: "Power of attorney to ProQatar", ar: "وكالة لبرو قطر" } : { en: "Authorisation", ar: "تفويض" },
      requested_at: new Date().toISOString(), expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(), requested_by: { id: 2, name: "You", staff: false },
      designated_signer: null, content_sha256: SHA(40 + n), valid_months: 12, signed_at: null, valid_until: null, signer: null, method: null, record_sha256: null, decided_reason: null, decided_at: null, body: body("Demo Trading W.L.L."),
    };
    state.signatures.unshift(s);
    return ok(view(s, role, true), 201);
  }
  let r = /^\/signatures\/([^/]+)$/.exec(path);
  if (r && m === "GET") {
    const s = state.signatures.find((x) => x.ref === r![1]);
    return s && mayView(role) ? ok(view(s, role, true)) : fail(404, "not_found", "Not found.");
  }
  r = /^\/signatures\/([^/]+)\/(sign|decline|certificate|record|download-url)$/.exec(path);
  if (r) {
    const s = state.signatures.find((x) => x.ref === r![1]);
    if (!s) return fail(404, "not_found", "Not found.");
    const act = r[2];
    if (act === "sign" && m === "POST") {
      const b = (req.json ?? {}) as any;
      if (!maySign(role)) return fail(403, "signer_not_allowed", "Only an owner or admin of the company can sign.");
      if (s.status === "signed") return fail(409, "already_signed", "This request is already signed.");
      if (s.status !== "pending") return fail(409, "signature_closed", "This request is closed.");
      if (b.document_hash !== s.content_sha256) return fail(409, "document_changed", "The text changed.");
      const fields: Record<string, string[]> = {};
      if (!b.signer_name || String(b.signer_name).trim().length < 3) fields.signer_name = ["Enter the full name."];
      if (b.id_type === "qid" && !/^\d{11}$/.test(String(b.id_number ?? ""))) fields.id_number = ["A QID has 11 digits."];
      if (b.method === "typed" && !String(b.typed_name ?? "").trim()) fields.typed_name = ["Type your name."];
      if (b.method === "drawn" && !String(b.signature ?? "").startsWith("data:image/png")) fields.signature = ["Draw your signature."];
      if (b.accept !== true) fields.accept = ["You must accept."];
      if (Object.keys(fields).length) return fail(400, "validation_error", "Some fields are not valid.", fields);
      Object.assign(s, {
        status: "signed", signed_at: new Date().toISOString(), valid_until: new Date(Date.now() + 365 * 86_400_000).toISOString(), method: b.method,
        signer: { id: 2, name: String(b.signer_name), role: role || "owner", id_type: b.id_type, id_number: String(b.id_number) }, record_sha256: SHA(99),
      });
      return ok(view(s, role, true));
    }
    if (act === "decline" && m === "POST") {
      if (s.status !== "pending") return fail(409, "signature_closed", "This request is closed.");
      Object.assign(s, { status: "declined", decided_reason: (req.json as any)?.reason || null, decided_at: new Date().toISOString() });
      return ok(view(s, role, true));
    }
    if (act === "certificate" && m === "GET") return s.status === "signed" ? ok({ ref: s.ref, signer: s.signer, record_sha256: s.record_sha256, verification: { valid: true } }) : fail(409, "not_signed", "Not signed yet.");
    if (act === "record" && m === "GET") return { status: 200, body: `<html><body>Signed record ${s.ref}</body></html>` };
    if (act === "download-url" && m === "GET") return ok({ url: `http://localhost/mock-download/${s.ref}.png`, expires_in: 300 });
  }
  // ----- reminders
  if (path === "/reminders" && m === "GET") {
    const results = Object.entries(state.reminders).map(([k, v]) => ({ target: { type: k.split(":")[0], id: Number(k.split(":")[1]) }, enabled: v.enabled, lead_days: v.lead_days.length ? v.lead_days : ACCOUNT, updated_at: v.updated_at }));
    return ok({ count: results.length, results, account_lead_days: ACCOUNT, available_lead_days: ACCOUNT });
  }
  r = /^\/(documents|employees)\/(\d+)\/reminder$/.exec(path);
  if (r) {
    const type = r[1] === "documents" ? "document" : "employee";
    const id = Number(r[2]);
    const key = `${type}:${id}`;
    if (m === "GET") return ok(setting(type, id));
    if (m === "PUT" || m === "PATCH") {
      const b = (req.json ?? {}) as any;
      const bad = (b.lead_days ?? []).filter((d: number) => !ACCOUNT.includes(d));
      if (bad.length) return fail(400, "validation_error", "Some fields are not valid.", { lead_days: ["Choose from 90, 60, 30, 7."] });
      state.reminders[key] = { enabled: b.enabled ?? state.reminders[key]?.enabled ?? true, lead_days: b.lead_days ?? state.reminders[key]?.lead_days ?? [], updated_at: new Date().toISOString() };
      return ok(setting(type, id));
    }
    if (m === "DELETE") {
      delete state.reminders[key];
      return { status: 204 };
    }
  }
  r = /^\/documents\/(\d+)\/remind$/.exec(path);
  if (r && m === "POST") {
    const id = Number(r[1]);
    const last = state.remindedAt[id];
    if (last && Date.now() - last < 3_600_000) return ok({ recipients: 1, sent: 0, already_sent_recently: true });
    state.remindedAt[id] = Date.now();
    return ok({ recipients: 1, sent: 1, already_sent_recently: false });
  }
  // ----- score history
  if (path === "/compliance/history" && m === "GET") {
    const days = Number(req.query.get("days") ?? 90);
    const score = snap.compliance?.score ?? 80;
    const today = new Date();
    const mk = (back: number, v: number) => ({ date: new Date(today.getTime() - back * 86_400_000).toISOString().slice(0, 10), score: v, counts: {} });
    const points = [mk(60, score - 6), mk(45, score - 4), mk(30, score - 5), mk(14, score - 2), mk(0, score)];
    return ok({ days, current: points[points.length - 1], points, change: 6, first_recorded: points[0]!.date, source: "snapshots", enough_history: true });
  }
  return null;
};
