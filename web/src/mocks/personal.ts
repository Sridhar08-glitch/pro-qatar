/**
 * Mock handlers for the individual app endpoints that the base mock does not cover (contract sections 5, 7, 8, 10, 11).
 * Same paths and shapes as API_CONTRACT.md. Test data only; never shipped. State hangs off the shared mock db object, so resetMockDb() resets it too.
 */
import { sniffBytes } from "@/lib/upload/validate";
import type { MockRequest, MockResponse } from "./backend";
import { handleMock, mockKit } from "./backend";

interface Me {
  id: number;
  full_name: string;
  full_name_ar: string;
  email: string;
  phone: string | null;
  individual: { id: number; name: string } | null;
  kind: "client" | "staff";
}
interface Store {
  profile: Record<string, unknown>;
  family: Record<string, unknown>[];
  vault: Record<string, unknown>[];
  updates: Record<string, unknown>[];
  tx: Record<string, unknown>[];
  topups: Record<string, unknown>[];
  prefs: { in_app: boolean; email: boolean; whatsapp: boolean; sms: boolean; lead_days: number[]; digest: boolean; available_lead_days: number[] };
  signatures: Record<string, unknown>[];
  reminders: { target: { type: string; id: number }; enabled: boolean; lead_days: number[]; updated_at: string }[];
  history: { date: string; score: number }[];
  remindedAt: Map<string, number>;
  messages: Map<string, Record<string, unknown>[]>;
  ratings: Map<string, number>;
  seq: number;
  totp: boolean;
  seeded?: boolean;
}
// shared through globalThis: the mock can be bundled into several server entries that must see one state
const g = globalThis as unknown as { __pqPersonalStores?: WeakMap<object, Map<number, Store>>; __pqPersonalSeeded?: Set<number> };
const stores = (g.__pqPersonalStores ??= new WeakMap<object, Map<number, Store>>());
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

function storeFor(me: Me): Store {
  const kit = mockKit();
  const root = kit.dbObject();
  let m = stores.get(root);
  if (!m) stores.set(root, (m = new Map()));
  let s = m.get(me.id);
  if (!s) {
    const family = kit.family() as Record<string, unknown>[];
    s = {
      profile: { id: me.individual?.id ?? 1, name: { en: me.full_name, ar: me.full_name_ar }, qid_number: "29876543210", nationality: "Qatar", phone: me.phone ?? "", email: me.email, city: "Doha", address: "", delivery_address: "Al Sadd, Doha", is_demo: true },
      family: family.map((f) => ({ ...f })),
      vault: [
        { id: 1, document_type: "qid", name: { en: "QID copy (front and back)", ar: "نسخة بطاقة الهوية (وجهان)" }, owner: me.full_name, employee_id: null, family_member_id: null, number: "", expiry_date: day(23), expiry_confirmed: true, days_left: 23, has_expiry: true, review_status: "approved", current_file: { id: 901, version: 1, is_current: true, name: "qid.png", content_type: "image/png", size: 149, uploaded_at: new Date().toISOString() } },
        { id: 2, document_type: "health-card", name: { en: "Health card", ar: "البطاقة الصحية" }, owner: me.full_name, employee_id: null, family_member_id: null, number: "H-4410928", expiry_date: day(200), expiry_confirmed: true, days_left: 200, has_expiry: true, review_status: "approved", current_file: null },
      ],
      updates: [
        { id: 15, title: { en: "New photo standard for residence renewals", ar: "معيار جديد للصورة في تجديد الإقامة" }, body: { en: "Photos must be taken on a plain white background.", ar: "يجب التقاط الصورة بخلفية بيضاء سادة." }, authority: { code: "MOI", name: { en: "Ministry of Interior", ar: "وزارة الداخلية" } }, reference_no: "MOCK-1", source_url: null, type: "new_document", severity: "important", status: "published", published_at: new Date().toISOString(), effective_date: day(0), client_deadline: day(14), services: ["rp-renew"], read: false, reasons: ["renewal"], open_documents: 0 },
      ],
      tx: [],
      topups: [],
      prefs: { in_app: true, email: true, whatsapp: true, sms: false, lead_days: [90, 60, 30, 7], digest: true, available_lead_days: [90, 60, 30, 7] },
      signatures: [],
      reminders: [],
      history: process.env.MOCK_PERSONAL_HISTORY === "1" ? [{ date: day(-30), score: 52 }, { date: day(-14), score: 61 }] : [],
      remindedAt: new Map(),
      messages: new Map(),
      ratings: new Map(),
      seq: 100,
      totp: false,
    };
    m.set(me.id, s);
  }
  return s;
}

type H = (req: MockRequest, m: RegExpMatchArray, me: Me, s: Store) => Promise<MockResponse> | MockResponse;
const routes: { method: string; re: RegExp; h: H }[] = [];
const route = (method: string, pattern: string, h: H) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, "([^/]+)")}/?$`), h });
const body = (req: MockRequest): Record<string, unknown> => (typeof req.json === "object" && req.json !== null ? (req.json as Record<string, unknown>) : {});
const num = (v: unknown, d = 0) => (typeof v === "number" ? v : Number(v) || d);

function radarOf(s: Store) {
  const items: Record<string, unknown>[] = [];
  const svcFor: Record<string, string> = { qid: "rp-renew", "health-card": "hc-renew", passport: "rp-passport", licence: "dl-renew" };
  for (const d of s.vault) {
    if (!d.expiry_date) continue;
    const dl = num(d.days_left);
    items.push({ document_id: d.id, document_type: d.document_type, name: d.name, owner: d.owner, employee_id: null, family_member_id: d.family_member_id, expiry_date: d.expiry_date, days_left: dl, urgency: dl < 0 ? "expired" : dl <= 7 ? "d7" : dl <= 30 ? "d30" : dl <= 60 ? "d60" : "d90", renewal_service: svcFor[String(d.document_type)] ?? null, renewable: !!svcFor[String(d.document_type)] });
  }
  return items.sort((a, b) => num(a.days_left) - num(b.days_left));
}

route("GET", "/individual", (_r, _m, _me, s) => mockKit().ok(s.profile));
route("PATCH", "/individual", (req, _m, _me, s) => {
  const b = body(req);
  for (const k of ["qid_number", "nationality", "city", "address", "delivery_address"]) if (typeof b[k] === "string") s.profile[k] = b[k];
  if (typeof b.name === "string") s.profile.name = { en: b.name, ar: typeof b.name_ar === "string" && b.name_ar ? b.name_ar : (s.profile.name as { ar: string }).ar };
  return mockKit().ok(s.profile);
});
route("PATCH", "/auth/me", (req, _m, me) => {
  const b = body(req);
  if (typeof b.phone === "string") me.phone = b.phone;
  if (typeof b.email === "string") me.email = b.email;
  return mockKit().ok({ id: me.id, full_name: me.full_name, email: me.email, phone: me.phone });
});
route("GET", "/individual/family", (_r, _m, _me, s) => mockKit().ok(s.family));
route("POST", "/individual/family", (req, _m, _me, s) => {
  const b = body(req);
  if (typeof b.name !== "string" || b.name.trim().length < 2) return mockKit().err(400, "validation_error", "Some fields are not valid.", { name: ["This field is required."] });
  const f = { id: ++s.seq, name: { en: b.name, ar: typeof b.name_ar === "string" && b.name_ar ? b.name_ar : b.name }, relation: b.relation ?? "other", date_of_birth: null, nationality: b.nationality ?? "", qid_number: b.qid_number ?? "", passport_number: "", documents: [] };
  s.family.push(f);
  return mockKit().ok(f, 201);
});
route("PATCH", "/individual/family/:id", (req, m, _me, s) => {
  const f = s.family.find((x) => String(x.id) === m[1]);
  if (!f) return mockKit().err(404, "not_found", "Not found.");
  const b = body(req);
  if (typeof b.name === "string") f.name = { en: b.name, ar: typeof b.name_ar === "string" && b.name_ar ? b.name_ar : b.name };
  for (const k of ["relation", "nationality", "qid_number"]) if (typeof b[k] === "string") f[k] = b[k];
  return mockKit().ok(f);
});
route("DELETE", "/individual/family/:id", (_r, m, _me, s) => {
  s.family = s.family.filter((x) => String(x.id) !== m[1]);
  return { status: 204 };
});
route("GET", "/radar", (_r, _m, _me, s) => {
  const items = radarOf(s);
  return mockKit().ok({ within_days: 400, count: items.length, items });
});
route("GET", "/documents", (_r, _m, _me, s) => mockKit().ok(mockKit().page(s.vault)));
route("POST", "/documents", async (req, _m, me, s) => {
  const file = req.form?.get("files") ?? req.form?.get("file");
  const type = String(req.form?.get("document_type") ?? "");
  if (!type) return mockKit().err(400, "validation_error", "Some fields are not valid.", { document_type: ["This field is required."] });
  if (!(file instanceof Blob)) return mockKit().err(400, "validation_error", "Some fields are not valid.", { files: ["Choose at least one file."] });
  if (!sniffBytes(new Uint8Array(await file.slice(0, 16).arrayBuffer()))) return mockKit().err(415, "file_type_not_allowed", "Only PDF, JPG and PNG files are accepted.");
  const exp = String(req.form?.get("expiry_date") ?? "");
  const dl = exp ? Math.round((new Date(`${exp}T00:00:00`).getTime() - new Date(day(0) + "T00:00:00").getTime()) / 86_400_000) : null;
  const doc = { id: ++s.seq, document_type: type, name: { en: type, ar: type }, owner: me.full_name, employee_id: null, family_member_id: req.form?.get("family_member_id") ? Number(req.form.get("family_member_id")) : null, number: String(req.form?.get("number") ?? ""), expiry_date: exp || null, expiry_confirmed: !!exp, days_left: dl, has_expiry: !!exp, review_status: "pending", current_file: { id: ++s.seq, version: 1, is_current: true, name: file instanceof File ? file.name : "file", content_type: "application/pdf", size: file.size, uploaded_at: new Date().toISOString() } };
  s.vault.push(doc);
  return mockKit().ok(doc, 201);
});
route("DELETE", "/documents/:id", (_r, m, _me, s) => {
  s.vault = s.vault.filter((x) => String(x.id) !== m[1]);
  return { status: 204 };
});
route("GET", "/documents/:id/download-url", (_r, m) => mockKit().ok({ url: `http://localhost/mock-download/${m[1]}`, expires_in: 300 }));
route("POST", "/documents/:id/extract", () => mockKit().ok({ id: 1, engine: "stub", fields: {}, confidence: 0, status: "done" }, 201));

route("GET", "/updates", (r, _m, _me, s) => {
  const only = r.query.get("dismissed") === "1";
  return mockKit().ok(mockKit().page(s.updates.filter((u) => (only ? u.dismissed === true : u.dismissed !== true))));
});
route("POST", "/updates/:id/dismiss", (_r, m, _me, s) => {
  const u = s.updates.find((x) => String(x.id) === m[1]);
  if (!u) return mockKit().err(404, "not_found", "Not found.");
  u.dismissed = true;
  return mockKit().ok({ dismissed: true, notice_id: Number(m[1]) });
});
route("DELETE", "/updates/:id/dismiss", (_r, m, _me, s) => {
  const u = s.updates.find((x) => String(x.id) === m[1]);
  if (!u) return mockKit().err(404, "not_found", "Not found.");
  u.dismissed = false;
  return mockKit().ok({ dismissed: false, notice_id: Number(m[1]) });
});
route("GET", "/updates/:id", (_r, m, _me, s) => {
  const u = s.updates.find((x) => String(x.id) === m[1]);
  return u ? mockKit().ok({ ...u, changes: [{ service: "rp-renew", fee_minor: null, gov_fee_estimate_minor: null, days_min: null, days_max: null, blocks_progress: true, suspended: false, documents: [{ document_type: "photo", action: "add", required: true }] }] }) : mockKit().err(404, "not_found", "Not found.");
});
route("POST", "/updates/:id/read", (_r, m, _me, s) => {
  const u = s.updates.find((x) => String(x.id) === m[1]);
  if (u) u.read = true;
  return { status: 204 };
});

route("GET", "/invoices", (_r, _m, me) => {
  const list = mockKit()
    .requests()
    .filter((r) => r.ownerUserId === me.id)
    .map((r) => ({ number: r.invoice.number, status: r.invoice.status, issued_on: r.invoice.issued_on, due_date: r.invoice.due_date, paid_at: r.invoice.paid_at, request: r.req.ref, fee_minor: r.invoice.fee_minor, gov_fee_minor: r.invoice.gov_fee_minor, discount_minor: r.invoice.discount_minor, total_minor: r.invoice.total_minor }));
  return mockKit().ok(mockKit().page(list));
});
route("GET", "/payments", (_r, _m, me) => {
  const list = mockKit()
    .requests()
    .filter((r) => r.ownerUserId === me.id)
    .flatMap((r) => r.invoice.payments.map((p) => ({ ...p, invoice: r.invoice.number, created_at: new Date().toISOString(), confirmed_at: p.status === "succeeded" ? new Date().toISOString() : null })));
  return mockKit().ok(mockKit().page(list));
});
route("GET", "/wallet/transactions", (_r, _m, _me, s) => mockKit().ok(mockKit().page(s.tx)));
route("GET", "/wallet/topups", (_r, _m, _me, s) => mockKit().ok(s.topups));
route("POST", "/wallet/topups", async (req, _m, _me, s) => {
  const amount = Number(req.form?.get("amount_minor") ?? 0);
  if (!(amount > 0)) return mockKit().err(400, "validation_error", "Some fields are not valid.", { amount_minor: ["Enter an amount."] });
  const proof = req.form?.get("proof");
  if (!(proof instanceof Blob)) return mockKit().err(400, "proof_required", "Upload the bank transfer proof.", { proof: ["This field is required."] });
  const t = { id: ++s.seq, amount_minor: amount, status: "pending", reference: String(req.form?.get("reference") ?? ""), created_at: new Date().toISOString() };
  s.topups.push(t);
  return mockKit().ok(t, 201);
});
route("GET", "/notification-preferences", (_r, _m, _me, s) => mockKit().ok(s.prefs));
for (const method of ["PATCH", "PUT"]) {
  route(method, "/notification-preferences", (req, _m, _me, s) => {
    const b = body(req);
    for (const k of ["in_app", "email", "whatsapp", "sms", "digest"] as const) if (typeof b[k] === "boolean") s.prefs[k] = b[k] as boolean;
    if (Array.isArray(b.lead_days)) s.prefs.lead_days = (b.lead_days as unknown[]).map(Number).filter((n) => s.prefs.available_lead_days.includes(n));
    return mockKit().ok(s.prefs);
  });
}
route("GET", "/requests/:ref/messages", (_r, m, _me, s) => mockKit().ok(s.messages.get(m[1] as string) ?? []));
route("POST", "/requests/:ref/messages", (req, m, me, s) => {
  const text = String(req.form?.get("body") ?? body(req).body ?? "").trim();
  if (!text) return mockKit().err(400, "validation_error", "Some fields are not valid.", { body: ["This field is required."] });
  const list = s.messages.get(m[1] as string) ?? [];
  const file = req.form?.get("files");
  const msg = { id: ++s.seq, side: "client", body: text, at: new Date().toISOString(), author: me.full_name, attachments: file instanceof File ? [{ name: file.name, size: file.size, content_type: file.type, url: "http://localhost/mock-download/att" }] : [] };
  list.push(msg);
  s.messages.set(m[1] as string, list);
  return mockKit().ok(msg, 201);
});
route("POST", "/requests/:ref/rate", (req, m, _me, s) => {
  s.ratings.set(m[1] as string, num(body(req).stars));
  return mockKit().ok({ stars: num(body(req).stars) });
});
route("GET", "/me/export", (_r, _m, me, s) => mockKit().ok({ exported_at: new Date().toISOString(), user: { name: me.full_name, email: me.email }, individual: s.profile, family: s.family, documents: s.vault }));
route("POST", "/me/deletion-request", (req, _m, _me, s) => {
  const ids = (body(req).document_ids as unknown[] | undefined) ?? [];
  if (!ids.length) return mockKit().err(400, "validation_error", "Some fields are not valid.", { document_ids: ["Choose at least one document."] });
  const before = s.vault.length;
  s.vault = s.vault.filter((d) => !ids.map(Number).includes(Number(d.id)));
  return mockKit().ok({ deleted: before - s.vault.length, retention_days: 30 });
});
route("POST", "/auth/password/change", (req) => (String(body(req).new_password ?? "").length < 8 ? mockKit().err(400, "weak_password", "The password is too weak.", { new_password: ["Use at least 8 characters."] }) : { status: 204 }));
route("POST", "/auth/2fa/setup", () => mockKit().ok({ secret: "JBSWY3DPEHPK3PXP", otpauth_uri: "otpauth://totp/ProQatar:demo?secret=JBSWY3DPEHPK3PXP&issuer=ProQatar" }));
route("POST", "/auth/2fa/enable", (req, _m, _me, s) => {
  if (String(body(req).code ?? "") !== "123456") return mockKit().err(400, "invalid_code", "That code is not correct.");
  s.totp = true;
  return mockKit().ok({ enabled: true });
});
route("POST", "/auth/2fa/disable", (_r, _m, _me, s) => {
  s.totp = false;
  return mockKit().ok({ enabled: false });
});

/* ---- e-signature (contract 17.3) ---- */
const hex = (text: string): string => {
  let h = 2166136261;
  let out = "";
  for (let i = 0; out.length < 64; i++) {
    h = Math.imul(h ^ (text.charCodeAt(i % Math.max(text.length, 1)) || 7) ^ i, 16777619) >>> 0;
    out += h.toString(16).padStart(8, "0");
  }
  return out.slice(0, 64);
};
const sigOut = (x: Record<string, unknown>, detail: boolean) => {
  const { body: text, evidence, ...rest } = x;
  return detail ? { ...rest, body: text, ...(x.status === "signed" ? { evidence } : {}) } : rest;
};
route("GET", "/signatures", (_r, _m, _me, s) => mockKit().ok(mockKit().page(s.signatures.map((x) => sigOut(x, false)))));
route("POST", "/signatures", (req, _m, me, s) => {
  const kind = String(body(req).kind ?? "");
  if (kind !== "poa" && kind !== "authorisation") return mockKit().err(400, "validation_error", "Some fields are not valid.", { kind: ["Choose a valid kind."] });
  const open = s.signatures.find((x) => x.kind === kind && x.status === "pending");
  if (open) return mockKit().ok(sigOut(open, false), 200);
  const n = s.signatures.length + 1;
  const text = { en: `I authorise ProQatar to act on behalf of ${me.full_name} for the services requested in the platform. (test text)`, ar: `أفوّض برو قطر بالتصرف نيابةً عن ${me.full_name_ar || me.full_name} في الخدمات المطلوبة. (نص اختبار)` };
  const sig = { ref: `SIG-${String(n).padStart(5, "0")}`, kind, status: "pending", owner: { type: "individual", id: me.individual?.id ?? 1, name: me.full_name }, title: { en: "Power of attorney for government transactions", ar: "وكالة لإنجاز المعاملات الحكومية" }, requested_at: new Date().toISOString(), expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(), requested_by: { id: me.id, name: me.full_name, staff: false }, designated_signer: null, content_sha256: hex(JSON.stringify(text) + n), valid_months: 12, can_sign: true, signed_at: null, valid_until: null, signer: null, method: null, record_sha256: null, decided_reason: null, decided_at: null, body: text };
  s.signatures.unshift(sig);
  return mockKit().ok(sigOut(sig, false), 201);
});
route("GET", "/signatures/:ref", (_r, m, _me, s) => {
  const x = s.signatures.find((y) => y.ref === m[1]);
  return x ? mockKit().ok(sigOut(x, true)) : mockKit().err(404, "not_found", "Not found.");
});
route("POST", "/signatures/:ref/sign", (req, m, me, s) => {
  const x = s.signatures.find((y) => y.ref === m[1]);
  if (!x) return mockKit().err(404, "not_found", "Not found.");
  if (x.status === "signed") return mockKit().err(409, "already_signed", "This authorisation is already signed.");
  if (x.status !== "pending") return mockKit().err(409, "signature_closed", "This request is closed.");
  const b = body(req);
  const fields: Record<string, string[]> = {};
  if (b.accept !== true) fields.accept = ["You must accept the text."];
  if (String(b.signer_name ?? "").trim().length < 3) fields.signer_name = ["This field is required."];
  if (b.id_type !== "qid" && b.id_type !== "passport") fields.id_type = ["Choose qid or passport."];
  if (b.id_type === "qid" && !/^\d{11}$/.test(String(b.id_number ?? ""))) fields.id_number = ["A QID has 11 digits."];
  if (b.method === "drawn" && !String(b.signature ?? "").startsWith("data:image/png;base64,")) fields.signature = ["Draw your signature."];
  if (b.method === "typed" && String(b.typed_name ?? "").trim().length < 3) fields.typed_name = ["Type your name."];
  if (b.method !== "drawn" && b.method !== "typed") fields.method = ["Choose drawn or typed."];
  if (Object.keys(fields).length) return mockKit().err(400, "validation_error", "Some fields are not valid.", fields);
  if (b.document_hash && b.document_hash !== x.content_sha256) return mockKit().err(409, "document_changed", "The text changed while you were reading it.");
  const now = new Date();
  const until = new Date(now.getTime() + 365 * 86_400_000);
  Object.assign(x, { status: "signed", signed_at: now.toISOString(), valid_until: until.toISOString().slice(0, 10), method: b.method, signer: { id: me.id, name: String(b.signer_name), role: "individual", id_type: b.id_type, id_number: b.id_number }, record_sha256: hex(String(x.content_sha256) + String(b.id_number)), can_sign: false, evidence: { signature_text: b.method === "typed" ? b.typed_name : "", verification: { valid: true, checks: { content: true, record: true, seal: true, signature_image: b.method === "drawn" } } } });
  return mockKit().ok(sigOut(x, true));
});
route("POST", "/signatures/:ref/decline", (req, m, _me, s) => {
  const x = s.signatures.find((y) => y.ref === m[1]);
  if (!x) return mockKit().err(404, "not_found", "Not found.");
  if (x.status !== "pending") return mockKit().err(409, "signature_closed", "This request is closed.");
  Object.assign(x, { status: "declined", can_sign: false, decided_at: new Date().toISOString(), decided_reason: String(body(req).reason ?? "") });
  return mockKit().ok(sigOut(x, true));
});
route("GET", "/signatures/:ref/certificate", (_r, m, _me, s) => {
  const x = s.signatures.find((y) => y.ref === m[1]);
  if (!x) return mockKit().err(404, "not_found", "Not found.");
  if (x.status !== "signed") return mockKit().err(409, "not_signed", "This authorisation is not signed yet.");
  return mockKit().ok({ ...sigOut(x, true), verification: (x.evidence as { verification: unknown }).verification });
});
route("GET", "/signatures/:ref/download-url", (_r, m) => mockKit().ok({ url: `http://localhost/mock-download/${m[1]}.png`, expires_in: 300 }));

/* ---- reminders (contract 17.4) and score history (17.5) ---- */
const remRow = (s: Store, type: string, id: number) => s.reminders.find((r) => r.target.type === type && r.target.id === id);
const remOut = (s: Store, type: "document" | "family_member", id: number, familyId?: number | null) => {
  const own = remRow(s, type, id);
  const person = type === "document" && familyId ? remRow(s, "family_member", familyId) : undefined;
  const src = own ?? person;
  return { target: { type, id }, enabled: src ? src.enabled : true, lead_days: src?.lead_days.length ? src.lead_days : s.prefs.lead_days, own: !!own, own_lead_days: own?.lead_days ?? [], source: own ? type : person ? "family_member" : "account", account_lead_days: s.prefs.lead_days, available_lead_days: s.prefs.available_lead_days, updated_at: own?.updated_at ?? null, ...(type === "document" ? { document_id: id } : {}) };
};
const remPut = (s: Store, type: "document" | "family_member", id: number, b: Record<string, unknown>) => {
  let r = remRow(s, type, id);
  if (!r) s.reminders.push((r = { target: { type, id }, enabled: true, lead_days: [], updated_at: "" }));
  if (typeof b.enabled === "boolean") r.enabled = b.enabled;
  if (Array.isArray(b.lead_days)) r.lead_days = (b.lead_days as unknown[]).map(Number).filter((n) => s.prefs.available_lead_days.includes(n));
  r.updated_at = new Date().toISOString();
};
route("GET", "/reminders", (_r, _m, _me, s) => mockKit().ok({ count: s.reminders.length, results: s.reminders, account_lead_days: s.prefs.lead_days, available_lead_days: s.prefs.available_lead_days }));
route("GET", "/documents/:id/reminder", (_r, m, _me, s) => mockKit().ok(remOut(s, "document", Number(m[1]), (s.vault.find((d) => String(d.id) === m[1]) as { family_member_id?: number | null } | undefined)?.family_member_id)));
for (const method of ["PUT", "PATCH"]) {
  route(method, "/documents/:id/reminder", (req, m, _me, s) => {
    if (!s.vault.some((d) => String(d.id) === m[1])) return mockKit().err(404, "not_found", "Not found.");
    remPut(s, "document", Number(m[1]), body(req));
    return mockKit().ok({ ...remOut(s, "document", Number(m[1])), next_reminder: { days_before: 7, date: day(1) } });
  });
  route(method, "/individual/family/:id/reminder", (req, m, _me, s) => {
    if (!s.family.some((f) => String(f.id) === m[1])) return mockKit().err(404, "not_found", "Not found.");
    remPut(s, "family_member", Number(m[1]), body(req));
    return mockKit().ok(remOut(s, "family_member", Number(m[1])));
  });
}
route("DELETE", "/documents/:id/reminder", (_r, m, _me, s) => {
  s.reminders = s.reminders.filter((r) => !(r.target.type === "document" && String(r.target.id) === m[1]));
  return { status: 204 };
});
route("GET", "/individual/family/:id/reminder", (_r, m, _me, s) => (s.family.some((f) => String(f.id) === m[1]) ? mockKit().ok(remOut(s, "family_member", Number(m[1]))) : mockKit().err(404, "not_found", "Not found.")));
route("DELETE", "/individual/family/:id/reminder", (_r, m, _me, s) => {
  s.reminders = s.reminders.filter((r) => !(r.target.type === "family_member" && String(r.target.id) === m[1]));
  return { status: 204 };
});
route("POST", "/documents/:id/remind", (_r, m, _me, s) => {
  if (!s.vault.some((d) => String(d.id) === m[1])) return mockKit().err(404, "not_found", "Not found.");
  const again = s.remindedAt.get(m[1] as string);
  const recent = !!again && Date.now() - again < 3_600_000;
  if (!recent) s.remindedAt.set(m[1] as string, Date.now());
  return mockKit().ok({ recipients: 1, sent: recent ? 0 : 1, already_sent_recently: recent });
});
route("GET", "/compliance/history", (_r, _m, _me, s) => {
  const score = 70;
  const today = { date: day(0), score, counts: { missing: 2, expired: 0, expiring: 2, expiring_soon: 2, unconfirmed: 0 } };
  const past = s.history.map((h) => ({ date: h.date, score: h.score, counts: today.counts }));
  const points = [...past, today];
  const enough = points.length >= 2;
  return mockKit().ok({ days: 90, current: today, points, change: enough ? score - (points[0]?.score ?? score) : null, first_recorded: past[0]?.date ?? null, source: "snapshots", enough_history: enough });
});

/** Called by handleMock after its own routes; returns null when the path is not one of ours. */
export async function personalMock(req: MockRequest, me: Me | null): Promise<MockResponse | null> {
  const path = req.path.replace(/\/+$/, "") || "/";
  if (me && process.env.MOCK_PERSONAL_SEED === "1") await ensureSeed(req, me, storeFor(me));
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = r.re.exec(path);
    if (!m) continue;
    if (!me) return mockKit().err(401, "not_authenticated", "Sign in to continue.");
    return r.h(req, m, me, storeFor(me));
  }
  return null;
}

/**
 * Optional showcase fixtures for the visual parity run only (MOCK_PERSONAL_SEED=1 on the server): the same shape of data the design demo shows
 * (three family members, fourteen documents, five applications, requested documents and four updates). Never used by tests or by the live app.
 */
async function ensureSeed(req: MockRequest, me: Me, s: Store): Promise<void> {
  const done = (g.__pqPersonalSeeded ??= new Set<number>());
  if (s.seeded || done.has(me.id) || process.env.MOCK_PERSONAL_SEED !== "1" || me.kind !== "client") return;
  s.seeded = true;
  done.add(me.id);
  const mk = (id: number, type: string, en: string, ar: string, owner: string, fam: number | null, d: number) => ({ id, document_type: type, name: { en, ar }, owner, employee_id: null, family_member_id: fam, number: String(28000000000 + id * 1234567), expiry_date: day(d), expiry_confirmed: true, days_left: d, has_expiry: true, review_status: "approved", current_file: null });
  const fm = [
    { id: 1, name: { en: "Nadia Khalil", ar: "نادية خليل" }, relation: "spouse" },
    { id: 2, name: { en: "Adam Khalil", ar: "آدم خليل" }, relation: "child" },
    { id: 3, name: { en: "Lina Khalil", ar: "لينا خليل" }, relation: "child" },
  ];
  const docs: [string, number | null, number][] = [["qid", null, 23], ["health-card", null, 47], ["passport", null, 410], ["licence", null, 9], ["vehicle-registration", null, 342], ["qid", 1, 14], ["health-card", 1, 88], ["passport", 1, 520], ["qid", 2, 120], ["health-card", 2, 5], ["passport", 2, 800], ["qid", 3, 200], ["health-card", 3, 200], ["passport", 3, 61]];
  const nm: Record<string, [string, string]> = { qid: ["Residence permit (QID)", "بطاقة الهوية (الإقامة)"], "health-card": ["Health card", "البطاقة الصحية"], passport: ["Passport", "جواز السفر"], licence: ["Driving licence", "رخصة القيادة"], "vehicle-registration": ["Vehicle registration (Istimara)", "استمارة المركبة"] };
  s.vault = docs.map(([t, f, d], i) => mk(i + 1, t, nm[t]![0], nm[t]![1], f ? fm[f - 1]!.name.en : me.full_name, f, d));
  s.family = fm.map((f, i) => ({ ...f, date_of_birth: null, nationality: "Qatar", qid_number: "", passport_number: "", documents: docs.filter((x) => x[1] === i + 1).map((x, j) => ({ id: 100 + i * 10 + j, document_type: x[0], expiry_date: day(x[2]), days_left: x[2] })) }));
  const up = (id: number, en: string, ar: string, wen: string, war: string, a: string, eff: number, dl: number | null, read: boolean) => ({ id, title: { en, ar }, body: { en: wen, ar: war }, authority: { code: a, name: { en: a, ar: a } }, reference_no: null, source_url: null, type: "new_document", severity: "important", status: "published", published_at: new Date().toISOString(), effective_date: day(eff), client_deadline: dl === null ? null : day(dl), services: [], read, reasons: [], open_documents: 0 });
  s.updates = [
    up(21, "New photo standard for residence permit renewals", "معيار جديد للصورة في تجديد الإقامة", "Photos must now be taken on a plain white background, without glasses.", "يجب أن تُلتقط الصورة بخلفية بيضاء سادة وبدون نظارة.", "MOI", 10, 30, false),
    up(22, "Health card holders can book a free yearly check-up", "حاملو البطاقة الصحية يحجزون فحصاً سنوياً مجانياً", "Booking opens online for all card holders. No new document is needed.", "يُفتح الحجز عبر الإنترنت لجميع حاملي البطاقة. لا حاجة إلى مستند جديد.", "MOPH", 5, null, false),
    up(23, "Driving licence: eye test certificate must be recent", "رخصة القيادة: يجب أن تكون شهادة فحص النظر حديثة", "When you renew, the eye test certificate must be dated within the last 6 months.", "عند التجديد يجب ألا يتجاوز تاريخ شهادة فحص النظر 6 أشهر.", "MOI", -3, 9, true),
    up(24, "Attested certificates now carry a verification QR code", "الشهادات المصدّقة تحمل الآن رمز QR للتحقق", "Employers and authorities can check an attested certificate online.", "يمكن لجهات العمل والجهات الرسمية التحقق من الشهادة المصدّقة عبر الإنترنت.", "MOFA", 20, null, true),
  ];
  const tok = req.token;
  const make = async (service: string, fam: number | null, stage: number, status: string, patch?: (r: Record<string, unknown>) => void) => {
    const res = await handleMock({ method: "POST", path: "/requests/", query: new URLSearchParams(), token: tok, json: { service, family_ids: fam ? [fam] : undefined, delivery: { method: "courier" } } });
    const ref = (res.body as { ref?: string } | undefined)?.ref;
    const st = mockKit().requests().find((x) => x.req.ref === ref);
    if (!st) return;
    const r = st.req as unknown as Record<string, unknown>;
    r.stage = stage;
    r.status = status;
    r.progress = Math.round((stage / 6) * 100);
    r.eta_date = day(status === "done" ? -20 : 3);
    if (status === "done") r.closed_at = new Date(Date.now() - 20 * 86_400_000).toISOString();
    if (fam) r.subjects = [{ employee_id: null, family_member_id: fam, name: fm[fam - 1]!.name.en }];
    patch?.(r);
    (st.invoice as unknown as Record<string, unknown>).status = "paid";
    (st.invoice as unknown as Record<string, unknown>).paid_at = new Date(Date.now() - 5 * 86_400_000).toISOString();
    if (status !== "done") {
      const t0 = Date.now() - 3_600_000;
      s.messages.set(ref as string, [
        { id: ++s.seq, side: "staff", body: "Hello, I am your officer. I have received your documents.", at: new Date(t0).toISOString(), author: "Omar Haddad", attachments: [] },
        { id: ++s.seq, side: "staff", body: "Please upload a clear copy of the page with your photo when you can.", at: new Date(t0 + 60_000).toISOString(), author: "Omar Haddad", attachments: [] },
        { id: ++s.seq, side: "client", body: "Thank you, I will upload it today.", at: new Date(t0 + 120_000).toISOString(), author: me.full_name, attachments: [] },
        { id: ++s.seq, side: "staff", body: "Great, we will start as soon as it arrives.", at: new Date(t0 + 180_000).toISOString(), author: "Omar Haddad", attachments: [] },
      ]);
    }
  };
  await make("attest-mofa", null, 6, "done");
  await make("veh-renew", null, 6, "done");
  await make("dl-renew", null, 2, "needs-docs");
  await make("hc-renew", 2, 5, "ready");
  await make("rp-renew", 1, 4, "waiting");
  // requested documents: one to do, one rejected, one in review, one approved (statuses patched onto the first slots)
  const slots = mockKit().requests().flatMap((x) => x.req.documents ?? []);
  const set = (i: number, status: string, extra?: Record<string, unknown>) => {
    const sl = slots[i] as unknown as Record<string, unknown> | undefined;
    if (!sl) return;
    sl.status = status;
    sl.due_date = day(i === 2 ? 2 : 4 + i);
    Object.assign(sl, extra ?? {});
  };
  slots.forEach((_, i) => set(i, "approved", { reviewed_at: new Date().toISOString() }));
  set(0, "requested", { update_id: null });
  set(1, "requested", { update_id: 21, source: "update" });
  set(2, "rejected", { rejection: { reason: "blurry", text: { en: "The attestation stamp is cut off at the bottom. Please photograph the whole page with all four corners visible.", ar: "ختم التصديق مقطوع من الأسفل. صوّر الصفحة كاملة بحيث تظهر الزوايا الأربع." } } });
  set(3, "under_review");
}
