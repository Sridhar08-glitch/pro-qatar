/**
 * Mock API for development and tests (NEVER shipped to production: the route handler refuses unless explicitly allowed).
 * Pure function `handleMock(req)` used by the Next route handlers (/api/mock/v1/* and /api/auth/*) and by the Vitest fetch stub.
 * Shapes and paths follow API_CONTRACT.md exactly, so mock and live behave the same. Fixtures are test data and live only under src/mocks.
 */
import catalogueJson from "./data/catalogue.json";
import { handleCompanyMock, type MockMember } from "./company";
import { handleSiteMock } from "./site";
import { personalMock } from "./personal";
import { staffMock } from "./staff";
import { sniffBytes } from "@/lib/upload/validate";
import type { CataloguePayload, DocumentSlot, Invoice, Payment, InvoiceLine, NotificationItem, PaymentMethodsInfo, PriceStatus, Service, ServiceRequest, SlotFile } from "@/lib/api/types";
import type { Localized } from "@/lib/i18n/config";

export interface MockRequest {
  method: string;
  /** Path after the API base, with leading slash: "/requests/". */
  path: string;
  query: URLSearchParams;
  token: string | null;
  json?: unknown;
  form?: FormData;
}
export interface MockResponse {
  status: number;
  body?: unknown;
}

// ---------------------------------------------------------------- fixtures (account payloads in the API's own shape)
interface MockUser {
  id: number;
  email: string;
  phone: string | null;
  full_name: string;
  full_name_ar: string;
  kind: "client" | "staff";
  staff_role: string;
  memberships: { company: { id: number; name: string; name_ar: string }; role: string; employee_id: number | null }[];
  individual: { id: number; name: string } | null;
  password: string;
  otp?: boolean;
  wallet: number;
}
const CO = { id: 1, name: "Test Trading W.L.L.", name_ar: "شركة الاختبار للتجارة" };
const USERS: MockUser[] = [
  { id: 101, email: "noura@example.test", phone: "+97455510001", full_name: "Noura Al-Emadi", full_name_ar: "نورة العمادي", kind: "client", staff_role: "", memberships: [], individual: { id: 1, name: "Noura Al-Emadi" }, password: "Demo#2026", wallet: 150_000 },
  { id: 102, email: "owner@example.test", phone: "+97455510002", full_name: "Hamad Al-Kuwari", full_name_ar: "حمد الكواري", kind: "client", staff_role: "", memberships: [{ company: CO, role: "owner", employee_id: null }], individual: { id: 2, name: "Hamad Al-Kuwari" }, password: "Demo#2026", wallet: 20_000 },
  { id: 103, email: "staff@example.test", phone: null, full_name: "Fatima Al-Mansouri", full_name_ar: "فاطمة المنصوري", kind: "staff", staff_role: "senior_officer", memberships: [], individual: null, password: "Demo#2026", wallet: 0 },
  { id: 105, email: "admin@example.test", phone: null, full_name: "Layla Admin", full_name_ar: "ليلى المشرفة", kind: "staff", staff_role: "admin", memberships: [], individual: null, password: "Demo#2026", wallet: 0 },
  { id: 104, email: "otp@example.test", phone: "+97455510004", full_name: "Omar Haddad", full_name_ar: "عمر حداد", kind: "client", staff_role: "", memberships: [], individual: { id: 3, name: "Omar Haddad" }, password: "Demo#2026", otp: true, wallet: 0 },
];
export const MOCK_OTP_CODE = "123456";

const FAMILY = [
  { id: 1, name: { en: "Layla Al-Emadi", ar: "ليلى العمادي" }, relation: "spouse", date_of_birth: null, nationality: "Qatar", qid_number: "", passport_number: "", documents: [] },
  { id: 2, name: { en: "Yousef Al-Emadi", ar: "يوسف العمادي" }, relation: "child", date_of_birth: null, nationality: "Qatar", qid_number: "", passport_number: "", documents: [] },
];

/** Same shape as GET /public/business/ (contract section 12). Bank details only for signed-in users. */
const BUSINESS = {
  configured: true,
  missing: [] as string[],
  legal_name: { en: "ProQatar (test profile)", ar: "برو قطر (ملف اختبار)" },
  trade_name: { en: "ProQatar", ar: "برو قطر" },
  address: { en: "Doha, Qatar", ar: "الدوحة، قطر" },
  phone: "+974 4000 0000",
  whatsapp: "+974 5000 0000",
  email: "support@example.test",
  opening_hours: [{ days_en: "Sunday to Thursday", days_ar: "الأحد إلى الخميس", from: "08:00", to: "16:00" }],
};
const BANK = { bank_name: "Test Bank", account_name: "ProQatar Test", iban: "QA00TEST000000000000000000000", reference_rules: { en: "Use the invoice number as the transfer reference.", ar: "استخدم رقم الفاتورة كمرجع للتحويل." } };

// ---------------------------------------------------------------- catalogue (contract section 4)
interface RawService {
  id: string;
  cat: string;
  auth: string;
  days: [number, number];
  fee: number;
  flow: string;
  co: boolean;
  pe: boolean;
  popular: boolean;
  en: string;
  ar: string;
  docs: string[];
}
interface RawCatalogue {
  authorities: Record<string, Localized>;
  categories: { id: string; icon: string; en: string; ar: string }[];
  docs: Record<string, Localized>;
  flows: Record<string, { id: number; en: string; ar: string }[]>;
  services: RawService[];
  bundles: { id: string; icon: string; en: string; ar: string; items: string[]; discount: number; days: [number, number] }[];
  lifecycles: { company: { id: string; en: string; ar: string; items: string[] }[]; employee: { id: string; en: string; ar: string; items: string[] }[] };
}
const RAW = catalogueJson as unknown as RawCatalogue;

/** Deterministic provenance so every price state appears in dev: ~1/5 verified, ~1/6 to be confirmed, the rest indicative; some services have no own fee set. */
function govStatusFor(i: number): PriceStatus {
  if (i % 5 === 0) return "verified";
  if (i % 6 === 1) return "to_confirm";
  return "indicative";
}
function govEstimate(s: RawService): number {
  const base = s.auth === "MOI" ? 30000 : s.auth === "MOL" ? 50000 : s.auth === "MOCI" ? 100000 : 20000;
  return base + (s.days[1] - s.days[0]) * 1000;
}

export function buildCatalogue(): CataloguePayload {
  const services: Service[] = RAW.services.map((s, i) => {
    const gov = govStatusFor(i);
    const unset = i % 17 === 3;
    return {
      id: s.id,
      category: s.cat,
      authority: { code: s.auth, ...(RAW.authorities[s.auth] ?? { en: s.auth, ar: s.auth }) },
      co: s.co,
      pe: s.pe,
      popular: s.popular,
      active: true,
      flow: s.flow,
      name: { en: s.en, ar: s.ar },
      lifecycle_status: "active",
      our_fee: unset ? { amount_minor: null, status: "unset", quote_required: true } : { amount_minor: s.fee * 100, status: "demo", quote_required: false },
      gov_fee: { estimate_minor: gov === "to_confirm" ? null : govEstimate(s), status: gov, policy: "at_cost", to_be_confirmed: gov === "to_confirm" },
      days: i % 7 === 2 ? { min: null, max: null, status: "to_confirm" } : { min: s.days[0], max: s.days[1], status: "research" },
      version: 1,
    };
  });
  return {
    authorities: Object.entries(RAW.authorities).map(([code, n]) => ({ code, en: n.en, ar: n.ar })),
    categories: RAW.categories.map((c) => ({ id: c.id, icon: c.icon, name: { en: c.en, ar: c.ar }, count: RAW.services.filter((s) => s.cat === c.id).length })),
    document_types: Object.entries(RAW.docs).map(([code, name]) => ({ code, name, scope: "person", accepted_types: ["pdf", "jpg", "png"], max_size_mb: 10, has_expiry: /passport|qid|licence|medical/.test(code) })),
    flows: Object.entries(RAW.flows).map(([key, stages]) => ({ key, rules: { docs_required_before_stage: 3, payment_required_before_stage: 3 }, stages: stages.map((st) => ({ n: st.id, label: { en: st.en, ar: st.ar } })) })),
    services,
    bundles: RAW.bundles.map((b) => ({ id: b.id, icon: b.icon, name: { en: b.en, ar: b.ar }, discount_pct: 0, days: { min: b.days[0], max: b.days[1] }, active: true, items: b.items })),
    lifecycles: {
      company: RAW.lifecycles.company.map((l) => ({ id: l.id, name: { en: l.en, ar: l.ar }, services: l.items })),
      employee: RAW.lifecycles.employee.map((l) => ({ id: l.id, name: { en: l.en, ar: l.ar }, services: l.items })),
    },
  };
}
let CAT: CataloguePayload | null = null;
const catalogue = (): CataloguePayload => (CAT ??= buildCatalogue());

// ---------------------------------------------------------------- state
interface StoredRequest {
  req: ServiceRequest;
  ownerUserId: number;
  invoice: Invoice;
}
interface Db {
  requests: StoredRequest[];
  paidKeys: Map<string, { number: string }>;
  notifications: NotificationItem[];
  wallets: Map<number, number>;
  seq: number;
  slotSeq: number;
  fileSeq: number;
  invSeq: number;
}
function freshDb(): Db {
  return {
    requests: [],
    paidKeys: new Map(),
    notifications: [{ id: 1, kind: "system", tone: "info", title: { en: "Welcome. Browse the catalogue and apply for a service.", ar: "مرحباً. تصفّح الكتالوج وقدّم على خدمة." }, body: { en: "", ar: "" }, link: "/me/apply", read: false, created_at: new Date().toISOString() }],
    wallets: new Map(USERS.map((u) => [u.id, u.wallet])),
    seq: 24900,
    slotSeq: 1000,
    fileSeq: 0,
    invSeq: 0,
  };
}
const g = globalThis as unknown as { __pqMockDb?: Db };
const db = (): Db => (g.__pqMockDb ??= freshDb());
export function resetMockDb(): void {
  g.__pqMockDb = freshDb();
}

// ---------------------------------------------------------------- helpers
const ok = (body: unknown, status = 200): MockResponse => ({ status, body });
const err = (status: number, code: string, message: string, fields?: Record<string, string[]>): MockResponse => ({ status, body: { error: { code, message, fields: fields ?? {} } } });

function userByToken(token: string | null): MockUser | null {
  if (!token?.startsWith("mock.")) return null;
  const [, id, exp] = token.split(".");
  if (!id || !exp || Number(exp) < Date.now()) return null;
  return USERS.find((u) => String(u.id) === id) ?? null;
}
export function issueTokens(id: number | string): { access: string; refresh: string } {
  return { access: `mock.${id}.${Date.now() + 30 * 60_000}`, refresh: `mockrt.${id}` };
}
function publicUser(u: MockUser, extra = false) {
  const base = {
    id: u.id,
    email: u.email,
    phone: u.phone,
    full_name: u.full_name,
    full_name_ar: u.full_name_ar,
    language: "en",
    kind: u.kind,
    staff_role: u.staff_role,
    email_verified: true,
    phone_verified: !!u.phone,
    is_demo: true,
  };
  return extra ? { ...base, memberships: u.memberships, individual: u.individual, context: { company_id: u.memberships[0]?.company.id ?? null, role: u.staff_role || u.memberships[0]?.role || "individual", permissions: [] } } : { ...base, memberships: u.memberships, individual: u.individual };
}

const asRecord = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const validPhone = (v: string): boolean => /^\+?974[3-7]\d{7}$/.test(v.replace(/[\s-]/g, "")) || /^[3-7]\d{7}$/.test(v.replace(/[\s-]/g, ""));

/** Document type codes a service requires (fixture data, used by the website mock for the service detail). */
export function mockServiceDocs(id: string): string[] {
  return RAW.services.find((s) => s.id === id)?.docs ?? [];
}

function serviceById(id: string): Service | undefined {
  return catalogue().services.find((s) => s.id === id);
}

function buildSlots(service: Service, ref: string): DocumentSlot[] {
  const types = catalogue().document_types;
  const raw = RAW.services.find((s) => s.id === service.id);
  return (raw?.docs ?? []).map((code) => {
    const d = db();
    d.slotSeq += 1;
    return {
      id: d.slotSeq,
      request: ref,
      update_id: null,
      document_type: code,
      name: types.find((t) => t.code === code)?.name ?? { en: code, ar: code },
      required: true,
      source: "service" as const,
      status: "requested" as const,
      due_date: null,
      overdue: false,
      note: "",
      instructions: { en: "", ar: "" },
      subject: { employee_id: null, family_member_id: null, name: null },
      accepted_types: ["pdf", "jpg", "png"],
      max_size_mb: 10,
      has_expiry: false,
      template_url: null,
      current_file: null,
      rejection: null,
      waived_reason: null,
    };
  });
}

function buildInvoice(service: Service, ref: string): Invoice {
  const d = db();
  d.invSeq += 1;
  const lines: InvoiceLine[] = [];
  let id = d.invSeq * 10;
  if (service.our_fee.amount_minor !== null) lines.push({ id: ++id, kind: "service_fee", description: { en: `${service.name.en} (our fee)`, ar: `${service.name.ar} (أتعابنا)` }, quantity: 1, unit_minor: service.our_fee.amount_minor, amount_minor: service.our_fee.amount_minor, authority: null, gov_paid_minor: null, receipt_url: null, at_cost: false });
  if (service.gov_fee.estimate_minor !== null) lines.push({ id: ++id, kind: "gov_fee", description: { en: `${service.name.en} (government fee, at cost)`, ar: `${service.name.ar} (الرسم الحكومي بالتكلفة)` }, quantity: 1, unit_minor: service.gov_fee.estimate_minor, amount_minor: service.gov_fee.estimate_minor, authority: service.authority.code, gov_paid_minor: null, receipt_url: null, at_cost: true });
  const fee = lines.filter((l) => l.kind === "service_fee").reduce((n, l) => n + l.amount_minor, 0);
  const gov = lines.filter((l) => l.kind === "gov_fee").reduce((n, l) => n + l.amount_minor, 0);
  const now = new Date();
  return { number: `INV-2026-${String(100 + d.invSeq).padStart(4, "0")}`, status: "unpaid", currency: "QAR", issued_on: now.toISOString().slice(0, 10), due_date: new Date(now.getTime() + 7 * 86_400_000).toISOString().slice(0, 10), paid_at: null, request: ref, fee_minor: fee, gov_fee_minor: gov, discount_minor: 0, total_minor: fee + gov, lines, payments: [] };
}

function detail(s: StoredRequest): ServiceRequest {
  const open = (s.req.documents ?? []).filter((x) => x.required && x.status === "requested").length;
  return { ...s.req, open_documents: open, invoices: [{ number: s.invoice.number, status: s.invoice.status, total_minor: s.invoice.total_minor, issued_on: s.invoice.issued_on }], history: [{ kind: "created", to_stage: 1, to_status: "in-progress", note: s.req.note, at: s.req.opened_at, by: null }] };
}

// ---------------------------------------------------------------- router
type Handler = (req: MockRequest, m: RegExpMatchArray, me: MockUser | null) => Promise<MockResponse> | MockResponse;
interface Route {
  method: string;
  re: RegExp;
  auth: boolean;
  h: Handler;
}
const routes: Route[] = [];
const route = (method: string, pattern: string, auth: boolean, h: Handler) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, "([^/]+)")}/?$`), auth, h });
const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

route("GET", "/system/status", false, () => ok({ demo_mode: process.env.MOCK_PERSONAL_SEED !== "1", /* the parity run compares layout against the demo, which has no banner */  demo_allowed: true, business_configured: true, business_missing_count: 0 }));
route("GET", "/public/business", false, (req) => ok(req.token ? { ...BUSINESS, bank: BANK } : BUSINESS));

// ---- catalogue
route("GET", "/catalogue/categories", false, () => ok(catalogue().categories));
route("GET", "/catalogue/authorities", false, () => ok(catalogue().authorities));
route("GET", "/catalogue/bundles", false, () => ok(catalogue().bundles));
route("GET", "/catalogue/lifecycles", false, () => ok(catalogue().lifecycles));
route("GET", "/catalogue/document-types", false, () => ok(catalogue().document_types));
route("GET", "/catalogue/flows", false, () => ok(catalogue().flows));
route("GET", "/catalogue/services", false, (req) => {
  const aud = req.query.get("audience");
  const q = (req.query.get("q") ?? "").toLowerCase();
  const list = catalogue().services.filter((s) => (!aud || (aud === "pe" ? s.pe : s.co)) && (!q || `${s.name.en} ${s.name.ar} ${s.id}`.toLowerCase().includes(q)));
  return ok(page(list));
});
route("GET", "/catalogue/services/:id", false, (_r, m) => {
  const s = serviceById(decodeURIComponent(m[1] ?? ""));
  return s ? ok(s) : err(404, "not_found", "Not found.");
});

// ---- auth
function loginBody(u: MockUser) {
  const t = issueTokens(u.id);
  return { mfa_required: false, user: publicUser(u), ...t };
}
route("POST", "/auth/login", false, (req) => {
  const b = asRecord(req.json);
  const identifier = str(b.identifier).trim().toLowerCase();
  const found = USERS.find((u) => u.email === identifier || (u.phone ?? "").replace(/\s/g, "") === identifier.replace(/\s/g, ""));
  if (!found || found.password !== str(b.password)) return err(401, "invalid_credentials", "The e-mail, phone or password is not correct.");
  if (found.otp) return ok({ mfa_required: true, challenge: `ch.${found.id}`, methods: ["otp"] });
  return ok(loginBody(found));
});
route("POST", "/auth/login/verify", false, (req) => {
  const b = asRecord(req.json);
  const id = Number(str(b.challenge).replace("ch.", ""));
  const found = USERS.find((u) => u.id === id);
  if (!found) return err(400, "invalid_code", "The code is not correct or has expired.");
  if (str(b.code) !== MOCK_OTP_CODE) return err(400, "invalid_code", "The code is not correct or has expired.");
  return ok(loginBody(found));
});
route("POST", "/auth/login/otp/request", false, (req) => {
  const found = USERS.find((u) => u.email === str(asRecord(req.json).identifier).toLowerCase());
  return ok({ challenge: `ch.${found?.id ?? "x"}`, expires_in: 600 });
});
route("POST", "/auth/token/refresh", false, (req) => {
  const id = str(asRecord(req.json).refresh).replace("mockrt.", "");
  const u = USERS.find((x) => String(x.id) === id);
  if (!u) return err(401, "invalid_token", "The session has expired. Please sign in again.");
  return ok(issueTokens(u.id));
});
route("POST", "/auth/logout", true, () => ({ status: 204 }));
route("GET", "/auth/sessions", true, () => ok([{ id: "s1", current: true }]));
route("GET", "/auth/me", true, (_r, _m, me) => ok(publicUser(me as MockUser, true)));
route("POST", "/auth/register/individual", false, (req) => {
  const b = asRecord(req.json);
  const fields: Record<string, string[]> = {};
  if (!str(b.full_name).trim()) fields.full_name = ["This field is required."];
  if (!str(b.email) && !str(b.phone)) fields.email = ["Provide an e-mail or a phone number."];
  else if (str(b.email) && !/^\S+@\S+\.\S+$/.test(str(b.email))) fields.email = ["Enter a valid email address."];
  if (str(b.email).toLowerCase() === "taken@example.test") fields.email = ["An account with this e-mail already exists."];
  if (str(b.phone) && !validPhone(str(b.phone))) fields.phone = ["Enter a valid Qatar mobile number."];
  if (str(b.password).length < 10) fields.password = ["This password is too short. It must contain at least 10 characters."];
  if (Object.keys(fields).length) return err(400, "validation_error", "Some fields are not valid.", fields);
  return ok({ user: { id: 999 }, ...issueTokens(999) }, 201);
});
route("POST", "/auth/register/company", false, (req) => {
  const b = asRecord(req.json);
  const fields: Record<string, string[]> = {};
  if (!str(b.full_name).trim()) fields.full_name = ["This field is required."];
  if (!str(b.company_name).trim()) fields.company_name = ["This field is required."];
  if (!str(b.email) && !str(b.phone)) fields.email = ["Provide an e-mail or a phone number."];
  if (str(b.password).length < 10) fields.password = ["This password is too short. It must contain at least 10 characters."];
  if (Object.keys(fields).length) return err(400, "validation_error", "Some fields are not valid.", fields);
  return ok({ user: { id: 998 }, company: { id: 9, name: str(b.company_name) }, ...issueTokens(998) }, 201);
});
route("POST", "/auth/password/forgot", false, () => ok({ challenge: "pw-challenge" }));
route("POST", "/auth/password/reset", false, (req) => {
  const b = asRecord(req.json);
  if (str(b.code) !== MOCK_OTP_CODE) return err(400, "invalid_code", "The code is not correct or has expired.", { code: ["The code is not correct or has expired."] });
  if (str(b.new_password).length < 10) return err(400, "weak_password", "This password is too short.", { new_password: ["This password is too short. It must contain at least 10 characters."] });
  return ok({ reset: true });
});
route("GET", "/auth/invitations/lookup", false, (req) => {
  if (req.query.get("token") === "expired") return err(400, "invalid_invitation", "This invitation is invalid or has expired.");
  return ok({ company: "Test Trading W.L.L.", email: "invitee@example.test", role: "hr", has_account: false });
});
route("POST", "/auth/invitations/accept", false, (req) => {
  if (str(asRecord(req.json).password).length < 10) return err(400, "weak_password", "This password is too short.", { password: ["This password is too short. It must contain at least 10 characters."] });
  return ok({ accepted: true });
});
route("GET", "/self-service/:token", false, (_r, m) => {
  const token = decodeURIComponent(m[1] ?? "");
  if (token === "expired") return err(410, "link_expired", "This link has expired. Ask your employer for a new one.");
  const types = catalogue().document_types;
  return ok({
    token,
    employee: { name: "Ali Raza", job_title: "Technician" },
    company: { en: CO.name, ar: CO.name_ar },
    documents: [
      { code: "qid", name: types.find((d) => d.code === "qid")?.name ?? { en: "QID", ar: "الهوية" }, status: "approved", expiry: "2027-03-01" },
      { code: "passport", name: types.find((d) => d.code === "passport")?.name ?? { en: "Passport", ar: "الجواز" }, status: "requested", expiry: null },
    ],
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  });
});

// ---- family, notifications, wallet, payment methods
route("GET", "/individual/family", true, () => ok(FAMILY));
route("GET", "/notifications", true, () => ok(page(db().notifications)));
route("POST", "/notifications/read-all", true, () => {
  db().notifications = db().notifications.map((n) => ({ ...n, read: true }));
  return { status: 204 };
});
route("POST", "/notifications/:id/read", true, (_r, m) => {
  db().notifications = db().notifications.map((n) => (String(n.id) === m[1] ? { ...n, read: true } : n));
  return { status: 204 };
});
route("GET", "/wallet", true, (_r, _m, me) => {
  const bal = db().wallets.get((me as MockUser).id) ?? 0;
  return ok({ balance_minor: bal, currency: "QAR", low_balance_minor: 100_000, low: bal < 100_000 });
});
route("GET", "/integrations/payment-methods", true, () => {
  const info: PaymentMethodsInfo = { methods: ["wallet", "bank_transfer"], card_providers: [], default_card_provider: "", currency: "QAR", min_minor: 0, max_minor: null, surcharge: { pct: "0.00", fixed_minor: 0 }, card_configured: false };
  return ok(info);
});

// ---- requests (contract section 6)
function visibleTo(me: MockUser, s: StoredRequest): boolean {
  return me.kind === "staff" || s.ownerUserId === me.id;
}
route("GET", "/requests", true, (req, _m, me) => {
  const status = req.query.get("status");
  const q = (req.query.get("q") ?? "").toLowerCase();
  const list = db().requests.filter((s) => visibleTo(me as MockUser, s) && (!status || s.req.status === status) && (!q || s.req.ref.toLowerCase().includes(q))).map(detail);
  return ok(page(list));
});
route("POST", "/requests", true, (req, _m, me) => {
  const b = asRecord(req.json);
  const service = serviceById(str(b.service));
  if (!service) return err(400, "validation_error", "Some fields are not valid.", { service: ["Choose a service."] });
  const user = me as MockUser;
  const individual = user.memberships.length === 0 || !!user.individual;
  if (individual && !service.pe) return err(409, "service_not_for_audience", "This service is not offered to your account type.");
  if (service.our_fee.quote_required) return err(409, "quote_required", "We need to prepare a quote for this service. Contact us.");
  const d = db();
  d.seq += 1;
  const ref = `PQ-${d.seq}`;
  const familyIds = Array.isArray(b.family_ids) ? (b.family_ids as number[]) : [];
  const members = FAMILY.filter((f) => familyIds.includes(f.id));
  const flow = catalogue().flows.find((f) => f.key === service.flow) ?? catalogue().flows[0];
  const invoice = buildInvoice(service, ref);
  const slots = buildSlots(service, ref);
  const req2: ServiceRequest = {
    ref,
    service: { id: service.id, name: service.name, authority: service.authority.code, category: service.category },
    bundle: null,
    owner: { type: "individual", id: user.individual?.id ?? 0, name: user.full_name },
    stage: 1,
    stages: flow?.stages ?? [],
    status: slots.length ? "needs-docs" : "in-progress",
    priority: "normal",
    progress: 17,
    officer: { id: 3, name: "Omar Haddad", name_ar: "عمر حداد" },
    opened_at: new Date().toISOString(),
    eta_date: null,
    sla_due_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
    sla_breached: false,
    closed_at: null,
    note: str(b.note),
    fees: { fee_minor: invoice.fee_minor, gov_fee_minor: invoice.gov_fee_minor, discount_minor: 0, total_minor: invoice.total_minor, currency: "QAR", gov_fee_at_cost: true },
    approval: { status: "none" },
    version: 1,
    items: [],
    subjects: members.map((m) => ({ employee_id: null, family_member_id: m.id, name: m.name.en })),
    open_documents: slots.length,
    documents: slots,
  };
  const stored: StoredRequest = { req: req2, ownerUserId: user.id, invoice };
  d.requests.unshift(stored);
  return ok(detail(stored), 201);
});
route("GET", "/requests/:ref", true, (_r, m, me) => {
  const s = db().requests.find((x) => x.req.ref === decodeURIComponent(m[1] ?? ""));
  return s && visibleTo(me as MockUser, s) ? ok(detail(s)) : err(404, "not_found", "Not found.");
});
route("GET", "/staff/requests", true, (_r, _m, me) => ((me as MockUser).kind === "staff" ? ok(page(db().requests.map(detail))) : err(403, "permission_denied", "You do not have permission.")));
route("GET", "/staff/requests/:ref", true, (_r, m, me) => {
  if ((me as MockUser).kind !== "staff") return err(403, "permission_denied", "You do not have permission.");
  const s = db().requests.find((x) => x.req.ref === decodeURIComponent(m[1] ?? ""));
  return s ? ok(detail(s)) : err(404, "not_found", "Not found.");
});
route("GET", "/staff/document-files/:id/url", true, (_r, m) => ok({ url: `http://localhost/mock-download/${m[1]}`, expires_in: 300 }));
route("GET", "/staff/setup-checklist", true, () => ok({ items: [{ key: "business_profile", done: true, label: { en: "Business profile", ar: "بيانات المنشأة" } }, { key: "card_provider", done: false, label: { en: "Card payment provider", ar: "مزود دفع بالبطاقات" } }], ready: false }));

route("GET", "/document-requests", true, (req, _m, me) => {
  const only = req.query.get("request");
  const slots = db().requests.filter((s) => visibleTo(me as MockUser, s) && (!only || s.req.ref === only)).flatMap((s) => s.req.documents ?? []);
  return ok(page(req.query.get("open") ? slots.filter((x) => x.status === "requested" || x.status === "rejected") : slots));
});
route("POST", "/document-requests/:id/upload", true, async (req, m, me) => {
  const id = Number(m[1]);
  const owner = db().requests.find((s) => visibleTo(me as MockUser, s) && (s.req.documents ?? []).some((x) => x.id === id));
  const slot = owner?.req.documents?.find((x) => x.id === id);
  if (!owner || !slot) return err(404, "not_found", "Not found.");
  const file = req.form?.get("files") ?? req.form?.get("file");
  if (!(file instanceof Blob)) return err(400, "validation_error", "Some fields are not valid.", { files: ["No file was submitted."] });
  const name = file instanceof File ? file.name : "file";
  if (file.size > 10 * 1024 * 1024) return err(413, "file_too_large", "The file is larger than 10 MB.");
  const real = sniffBytes(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!real) return err(415, "file_type_not_allowed", "Only PDF, JPG and PNG files are accepted.");
  // test hook mirroring the backend: a file named like a corrupt one is refused
  if (/corrupt/i.test(name)) return err(400, "file_corrupt", "The file could not be read. Upload the original file.");
  await new Promise((res) => setTimeout(res, 250));
  const d = db();
  d.fileSeq += 1;
  const f: SlotFile = { id: d.fileSeq, version: (slot.current_file?.version ?? 0) + 1, is_current: true, name, content_type: real, size: file.size, uploaded_at: new Date().toISOString(), uploaded_by: (me as MockUser).full_name, scan_status: "not_scanned", review_status: "pending" };
  slot.current_file = f;
  slot.status = "uploaded";
  slot.rejection = null;
  if ((owner.req.documents ?? []).every((x) => !x.required || x.status !== "requested") && owner.req.status === "needs-docs") owner.req.status = "in-progress";
  return ok(slot);
});

// ---- billing (contract section 8)
route("GET", "/invoices/:no", true, (_r, m, me) => {
  const s = db().requests.find((x) => x.invoice.number === decodeURIComponent(m[1] ?? "") && visibleTo(me as MockUser, x));
  return s ? ok(s.invoice) : err(404, "not_found", "Not found.");
});
route("POST", "/invoices/:no/pay", true, (req, m, me) => {
  const user = me as MockUser;
  const s = db().requests.find((x) => x.invoice.number === decodeURIComponent(m[1] ?? "") && visibleTo(user, x));
  if (!s) return err(404, "not_found", "Not found.");
  const inv = s.invoice;
  const body = req.form ? { method: str(req.form.get("method")), idempotency_key: str(req.form.get("idempotency_key")), reference: str(req.form.get("reference")) } : asRecord(req.json);
  const key = str(body.idempotency_key);
  if (!key) return err(400, "validation_error", "Some fields are not valid.", { idempotency_key: ["This field is required."] });
  const seen = db().paidKeys.get(key);
  if (seen) return ok({ payment: inv.payments[inv.payments.length - 1], invoice: inv });
  if (inv.status === "paid") return err(409, "invoice_not_payable", "This invoice cannot be paid.");
  const method = str(body.method);
  const base = { id: inv.payments.length + 1, invoice: inv.number, provider: method, amount_minor: inv.total_minor, surcharge_minor: 0, redirect_url: null, failure_reason: null };
  const mk = (m: string, status: string, ref: string | null): Payment => ({ ...base, method: m as Payment["method"], status, reference_note: ref });
  if (method === "wallet") {
    const bal = db().wallets.get(user.id) ?? 0;
    if (bal < inv.total_minor) return err(402, "insufficient_balance", "The wallet balance is not enough.");
    db().wallets.set(user.id, bal - inv.total_minor);
    const p = mk("wallet", "succeeded", null);
    inv.payments.push(p);
    inv.status = "paid";
    inv.paid_at = new Date().toISOString();
    db().paidKeys.set(key, { number: inv.number });
    return ok({ payment: p, invoice: inv }, 201);
  }
  if (method === "bank_transfer" || method === "fawran") {
    if (!str(body.reference).trim()) return err(400, "reference_required", "Enter the transfer reference.", { reference: ["This field is required."] });
    if (!(req.form?.get("proof") instanceof Blob)) return err(400, "proof_required", "Upload the bank transfer proof.", { proof: ["This field is required."] });
    const p = mk(method, "pending", str(body.reference));
    inv.payments.push(p);
    db().paidKeys.set(key, { number: inv.number });
    return ok({ payment: p, invoice: inv }, 201);
  }
  return err(400, "method_not_available", "This payment method is not available.", { alternatives: ["wallet", "bank_transfer"] });
});

// ---- public
route("POST", "/public/track", false, (req) => {
  const b = asRecord(req.json);
  const ref = str(b.reference).trim().toUpperCase();
  const contact = str(b.contact).replace(/\D/g, "");
  const s = db().requests.find((x) => x.req.ref === ref);
  if (!s || contact.length < 4) return err(404, "not_found", "We could not find a request with these details.");
  return ok({ reference: s.req.ref, service: s.req.service?.name ?? s.req.bundle?.name, stage: s.req.stage, stages: s.req.stages, status: s.req.status, eta_date: s.req.eta_date, opened_at: s.req.opened_at, needs_action: s.req.status === "needs-docs" });
});

// ---------------------------------------------------------------- entry
export async function handleMock(req: MockRequest): Promise<MockResponse> {
  const path = req.path.replace(/\/+$/, "") || "/";
  const me = userByToken(req.token);
  const company = await handleCompanyMock(req, me as unknown as MockMember | null);
  if (company) return company;
  const site = await handleSiteMock(req, path);
  if (site) return site;
  const personal = await personalMock(req, me as unknown as Parameters<typeof personalMock>[1]);
  if (personal) return personal;
  const staffRes = await staffMock(req, me);
  if (staffRes) return staffRes;
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = r.re.exec(path);
    if (!m) continue;
    if (r.auth && !me) return err(401, "not_authenticated", "Sign in to continue.");
    return r.h(req, m, me);
  }
  return err(404, "not_found", `No mock route for ${req.method} ${path}`);
}

/** Internals the per-app mock modules (personal.ts) build on. */
export function mockKit() {
  return { ok, err, page, dbObject: (): object => db(), requests: () => db().requests, family: (): unknown[] => FAMILY };
}
