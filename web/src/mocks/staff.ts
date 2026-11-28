/**
 * Mock API for the STAFF console (development and unit/e2e tests only; never shipped as product data).
 * Shapes equal API_CONTRACT.md sections 6-14. State is in memory and resets with the page.
 */
import type { MockRequest, MockResponse } from "./backend";

const ok = (body: unknown, status = 200): MockResponse => ({ status, body });
const fail = (status: number, code: string, message: string, fields?: Record<string, string[]>): MockResponse => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
const pageOf = <T,>(rows: T[]) => ({ count: rows.length, next: null, previous: null, results: rows });
const bi = (en: string, ar: string) => ({ en, ar });
const STAGES = [1, 2, 3, 4, 5, 6].map((n) => ({ n, label: bi(["Request received", "Documents check", "Submitted", "Authority review", "Ready", "Delivered"][n - 1]!, ["تم الاستلام", "مراجعة المستندات", "تم التقديم", "مراجعة الجهة", "جاهز", "تم التسليم"][n - 1]!) }));

interface Req { ref: string; stage: number; status: string; priority: string; officer: { id: number; name: string } | null; service: string; client: string; docs: { id: number; status: string; name: ReturnType<typeof bi>; file: boolean }[]; notes: { id: number; body: string; internal: boolean }[] }
const state = {
  reqs: [
    { ref: "PQ-90001", stage: 2, status: "needs-docs", priority: "normal", officer: { id: 3, name: "Omar Haddad" }, service: "Health card renewal", client: "Test Company", docs: [{ id: 501, status: "uploaded", name: bi("QID copy", "نسخة الهوية"), file: true }], notes: [] },
    { ref: "PQ-90002", stage: 3, status: "in-progress", priority: "high", officer: null, service: "Commercial licence renewal", client: "Test Company", docs: [], notes: [] },
    ...[["Residence permit renewal", "Atlas Logistics", 1, "needs-docs"], ["Work visa", "Atlas Logistics", 2, "needs-docs"], ["Company licence renewal", "Gulf Pearl Trading", 3, "in-progress"], ["Health card renewal", "Gulf Pearl Trading", 4, "waiting"], ["Chamber renewal", "Doha Fresh Foods", 5, "ready"], ["Establishment card", "Doha Fresh Foods", 1, "in-progress"], ["Driving licence renewal", "Al Wakra Contracting", 2, "needs-docs"], ["Tax registration", "Al Wakra Contracting", 3, "in-progress"], ["Residence permit renewal", "Pearl Medical Centre", 4, "waiting"], ["Work permit", "Pearl Medical Centre", 1, "in-progress"], ["Trade name reservation", "Lusail Interiors", 2, "needs-docs"], ["Commercial registration renewal", "Lusail Interiors", 3, "in-progress"], ["Family visa", "Khalifa Family Office", 5, "ready"], ["Health card", "Khalifa Family Office", 2, "needs-docs"]].map(([service, client, stage, status], i) => ({ ref: `PQ-900${String(i + 3).padStart(2, "0")}`, stage: stage as number, status: status as string, priority: i % 5 === 0 ? "high" : "normal", officer: i % 4 === 3 ? null : { id: 3 + (i % 3), name: ["Omar Haddad", "Priya Nair", "Khalid Al-Sulaiti"][i % 3]! }, service: service as string, client: client as string, docs: [{ id: 600 + i, status: i % 3 === 0 ? "uploaded" : "approved", name: bi("Passport copy", "نسخة جواز السفر"), file: true }], notes: [] })),
  ] as Req[],
  topups: [{ id: 1, amount_minor: 50000, status: "pending", method: "bank_transfer", reference_note: "TRX-1", created_at: "2026-01-02T08:00:00Z", decided_at: null, reject_reason: null, proof_url: null, client: "Test Company" }],
  updates: [
    ["Photo now required for residence renewal", "الصورة مطلوبة الآن لتجديد الإقامة", "MOI", "new_document", "important", "published"],
    ["Wage Protection System deadline changed", "تغيير موعد نظام حماية الأجور", "MOL", "deadline", "critical", "draft"],
    ["Chamber membership fee review", "مراجعة رسوم عضوية الغرفة", "QCC", "fee_change", "info", "draft"],
  ].map(([en, ar, auth, type, severity, status], i) => ({ id: 3 - i, title: bi(en!, ar!), body: bi("", ""), authority: { code: auth, name: bi(auth!, auth!) }, reference_no: null, source_url: null, type, severity, status, published_at: status === "published" ? "2026-01-05T08:00:00Z" : null, effective_date: "2026-02-01", client_deadline: "2026-03-01", is_public: false, attachment_url: null, services: ["rp-renew"], changes: [{ service: "rp-renew", documents: [{ document_type: "photo", action: "add", required: true, instructions: bi("", "") }] }], confidence: "unverified", sources: [], needs_verification: [], origin: i === 1 ? "research" : "staff", audience: ["open_requests"], renewal_window_days: 90, reopen_open_requests: false, superseded_by: null, withdrawn_reason: null, fanout_completed_at: null, created_at: "2026-01-04T00:00:00Z" })) as Record<string, unknown>[],
  business: { legal_name: bi("", ""), trade_name: bi("", ""), logo_url: null, cr_no: null, licence_no: null, tax_no: null, tax_details: null, address: bi("", ""), map_url: null, phone: null, whatsapp: null, email: null, support: { email: null, phone: null }, opening_hours: [], social_links: {}, brand_settings: {}, missing: ["legal_name", "phone", "email"], configured: false } as Record<string, unknown>,
  verified: false,
  demo: true,
  dismissed: new Set<string>(),
  tasks: [
    { id: 1, title: "Call Atlas Logistics about the licence", notes: "", due_date: "2026-01-09", overdue: true, done: false, done_at: null, assignee: { id: 2, name: "Fatima Al-Mansouri" }, created_by: { id: 2, name: "Fatima Al-Mansouri" }, request: null, company: { id: 1, name: "Atlas Logistics W.L.L." }, individual: null, created_at: "2026-01-02T08:00:00Z" },
    { id: 2, title: "Check the health card receipt", notes: "", due_date: null, overdue: false, done: false, done_at: null, assignee: { id: 2, name: "Fatima Al-Mansouri" }, created_by: null, request: "PQ-90001", company: null, individual: null, created_at: "2026-01-03T08:00:00Z" },
  ] as Record<string, unknown>[],
  campaigns: [{ id: 1, kind: "company", stage: "launch", title: bi("Welcome offer", "عرض ترحيبي"), body: bi("Start your trade licence renewal with us.", "ابدأ تجديد رخصتك التجارية معنا."), service: null, status: "draft", recipients: 0, sent_at: null, created_at: "2026-01-04T08:00:00Z", created_by: "Fatima Al-Mansouri" }] as Record<string, unknown>[],
  partnerCopies: 0,
  sigs: [
    { ref: "SIG-00001", kind: "poa", status: "signed", company: 1, owner: "Atlas Logistics W.L.L.", signer: "Hamad Al-Kuwari" },
    { ref: "SIG-00002", kind: "authorisation", status: "pending", company: 2, owner: "Gulf Pearl Trading W.L.L.", signer: null },
  ] as { ref: string; kind: string; status: string; company: number; owner: string; signer: string | null; designated?: { id: number; name: string } | null; reason?: string }[],
};

function detail(r: Req) {
  return {
    ref: r.ref, service: { id: "hc-renew", name: bi(r.service, r.service), authority: "MOPH", category: "health" }, bundle: null, owner: { type: "company", id: 1, name: r.client }, stage: r.stage, stages: STAGES, status: r.status, priority: r.priority, progress: Math.round((r.stage / 6) * 100),
    officer: r.officer, opened_at: "2026-01-01T08:00:00Z", eta_date: null, sla_due_date: "2026-01-20", sla_breached: false, closed_at: null, quantity: 1, note: "", on_hold_reason: "", escalated: false, stuck: false, open_documents: r.docs.filter((d) => d.status !== "approved").length, time_spent_minutes: 0, version: 1,
    fees: { fee_minor: 25000, gov_fee_minor: 5000, discount_minor: 0, total_minor: 30000, currency: "QAR", gov_fee_at_cost: true }, approval: { status: "none" }, items: [], subjects: [],
    history: [{ kind: "created", from_stage: null, to_stage: 1, from_status: "", to_status: "in-progress", note: "", at: "2026-01-01T08:00:00Z", by: "Client" }],
    documents: r.docs.map((d) => ({ id: d.id, request: r.ref, update_id: null, document_type: "qid", name: d.name, required: true, source: "service", status: d.status, due_date: null, overdue: false, note: "", instructions: bi("", ""), subject: { employee_id: null, family_member_id: null, name: null }, current_file: d.file ? { id: d.id, name: "qid.pdf", size: 20480 } : null, rejection: null, waived_reason: null })),
    invoices: [{ number: "INV-0001", status: "paid", total_minor: 30000, issued_on: "2026-01-01" }], messages: r.notes.map((n) => ({ id: n.id, body: n.body, internal: n.internal, author: "Staff", created_at: "2026-01-02T08:00:00Z" })), checklist: [], canned_replies: [],
  };
}
const NAMES = ["Atlas Logistics", "Gulf Pearl Trading", "Doha Fresh Foods", "Al Wakra Contracting", "Pearl Medical Centre", "Lusail Interiors", "Khalifa Family Office", "West Bay Consulting", "Corniche Hospitality", "Msheireb Studio", "Test Company"];
const COMPANIES = NAMES.map((n, i) => ({ id: i + 1, name: bi(`${n} W.L.L.`, `${n} ذ.م.م`), plan: ["business-care", "payg", "enterprise"][i % 3]!, city: "Doha", since: "2025-0" + (1 + (i % 9)) + "-10", employees: 3 + i * 2, open_requests: i % 5, next_expiry: { date: "2026-12-01", days_left: [-3, 6, 14, 25, 40, 75][i % 6]!, document_type: "qid" }, outstanding_minor: i % 3 === 0 ? 0 : 21200 * (i % 4), officer: i % 4 === 3 ? null : { id: 2, name: "Fatima Al-Mansouri" }, compliance_score: [92, 81, 64, 88, 73, 95][i % 6]! }));
const RADAR = Array.from({ length: 14 }, (_, i) => ({ document_id: 100 + i, document_type: ["qid", "health-card", "passport", "work-permit"][i % 4]!, name: bi(["QID copy", "Health card", "Passport", "Work permit"][i % 4]!, ["نسخة الهوية", "البطاقة الصحية", "جواز السفر", "تصريح العمل"][i % 4]!), owner: ["Ahmed Ibrahim", "Sanjay Kumar", "Rahim Uddin", "Joseph Mathew"][i % 4]!, employee_id: i, family_member_id: null, expiry_date: "2026-12-01", days_left: [-6, 4, 9, 18, 33, 52, 80][i % 7]!, urgency: "d30", renewal_service: "rp-renew", renewable: true, client: NAMES[i % 10]!, client_type: "company", client_id: (i % 10) + 1 }));

const sigRow = (g: (typeof state.sigs)[number]) => ({
  ref: g.ref, kind: g.kind, status: g.status, owner: { type: "company", id: g.company, name: g.owner }, title: bi(g.kind === "poa" ? "Power of attorney" : g.kind === "authorisation" ? "Authorisation" : "Engagement letter", g.kind === "poa" ? "توكيل" : g.kind === "authorisation" ? "تفويض" : "خطاب تعاقد"),
  requested_at: "2026-01-05T08:00:00Z", expires_at: "2026-01-19T08:00:00Z", requested_by: { id: 2, name: "Fatima Al-Mansouri", staff: true }, designated_signer: g.designated ?? null, content_sha256: "a".repeat(64), valid_months: 12, can_sign: false,
  signed_at: g.status === "signed" ? "2026-01-06T09:30:00Z" : null, valid_until: g.status === "signed" ? "2027-01-06" : null,
  signer: g.status === "signed" ? { id: 9, name: g.signer ?? "Signer", role: "owner", id_type: "qid", id_number: "29850000001" } : null, method: g.status === "signed" ? "drawn" : null, record_sha256: g.status === "signed" ? "b".repeat(64) : null, decided_reason: g.reason ?? null, decided_at: null,
});
const sigDetail = (g: (typeof state.sigs)[number]) => ({
  ...sigRow(g), body: bi(`I authorise the provider to act for ${g.owner} before the authorities listed in the scope.`, `أفوّض مقدم الخدمة بالتصرف نيابة عن ${g.owner} أمام الجهات المذكورة.`),
  ...(g.status === "signed" ? { evidence: { signer_ip: "203.0.113.7", signer_user_agent: "Mozilla/5.0", signature_text: null, seal: "c".repeat(64), verification: { valid: true, checks: { content: true, record: true, seal: true, signature_image: true } } } } : {}),
});
const body = (req: MockRequest): Record<string, unknown> => (req.json && typeof req.json === "object" ? (req.json as Record<string, unknown>) : {});

export async function staffMock(req: MockRequest, me: { kind?: string; staff_role?: string } | null): Promise<MockResponse | null> {
  const path = req.path.replace(/\/+$/, "") || "/";
  const isStaffPath = path.startsWith("/staff/") || (me?.kind === "staff" && ((req.method === "POST" && path === "/requests") || /^\/expiry\/\d+\/renew$/.test(path))) || path === "/rejection-reasons" || path === "/auth/roles" || (path.startsWith("/invoices/") && me?.kind === "staff");
  if (!isStaffPath) return null;
  if (!me || me.kind !== "staff") return fail(403, "permission_denied", "You do not have permission.");
  const m = req.method;
  let x: RegExpExecArray | null;

  if (m === "POST" && path === "/requests") {
    const b = body(req);
    const owner = b.company ? COMPANIES.find((c) => c.id === Number(b.company)) : null;
    if (!owner && !b.individual) return fail(400, "validation_error", "Some fields are not valid.", { company: ["Choose a company or an individual."] });
    const ref = `PQ-9${String(state.reqs.length + 10).padStart(4, "0")}`;
    const r: Req = { ref, stage: 1, status: "in-progress", priority: "normal", officer: null, service: String(b.service ?? "service"), client: owner ? owner.name.en : "Individual client", docs: [], notes: [] };
    state.reqs.unshift(r);
    return ok(detail(r), 201);
  }
  if ((x = /^\/expiry\/(\d+)\/renew$/.exec(path)) && m === "POST") {
    const r: Req = { ref: `PQ-9${String(state.reqs.length + 10).padStart(4, "0")}`, stage: 1, status: "in-progress", priority: "normal", officer: null, service: "Renewal", client: "Atlas Logistics W.L.L.", docs: [], notes: [] };
    state.reqs.unshift(r);
    return ok(detail(r), 201);
  }
  if (path === "/staff/companies" && m === "POST") {
    const b = body(req);
    if (!String(b.name ?? "").trim()) return fail(400, "validation_error", "Some fields are not valid.", { name: ["This field is required."] });
    if (b.cr_no && COMPANIES.some((c) => (c as { cr?: string }).cr === String(b.cr_no))) return fail(409, "conflict", "A company with this CR number already exists.");
    const c = { id: COMPANIES.length + 1, name: bi(String(b.name), String(b.name_ar || b.name)), plan: String(b.plan ?? "payg"), city: String(b.city ?? ""), since: "2026-01-10", employees: 0, open_requests: 0, next_expiry: null, outstanding_minor: 0, officer: null, compliance_score: 100, cr: b.cr_no ? String(b.cr_no) : undefined } as unknown as (typeof COMPANIES)[number];
    COMPANIES.push(c);
    return ok(c, 201);
  }
  if (path === "/staff/individuals") return ok(pageOf([{ id: 1, name: bi("Aisha Al-Thani", "عائشة آل ثاني"), qid_number: null, phone: "+974 5555 0100", is_demo: false }]));
  if (path === "/staff/signatures" && m === "GET") {
    const st = req.query.get("status"), kd = req.query.get("kind"), co = req.query.get("company");
    return ok(pageOf(state.sigs.filter((g) => (!st || st.split(",").includes(g.status)) && (!kd || g.kind === kd) && (!co || g.company === Number(co))).map(sigRow)));
  }
  if (path === "/staff/signatures" && m === "POST") {
    const b = body(req);
    const owner = COMPANIES.find((c) => c.id === Number(b.company));
    if (!owner && !b.individual) return fail(400, "validation_error", "Some fields are not valid.", { company: ["Choose a company or an individual."] });
    const g = { ref: `SIG-${String(state.sigs.length + 1).padStart(5, "0")}`, kind: String(b.kind), status: "pending", company: owner?.id ?? 0, owner: owner ? owner.name.en : "Individual client", signer: null, designated: b.designated_signer ? { id: Number(b.designated_signer), name: "Hamad Al-Kuwari" } : null };
    state.sigs.unshift(g);
    return ok(sigDetail(g), 201);
  }
  if ((x = /^\/staff\/signatures\/([^/]+)(?:\/(cancel|remind|certificate|download-url))?$/.exec(path))) {
    const g = state.sigs.find((q) => q.ref === x![1]);
    if (!g) return fail(404, "not_found", "Not found.");
    if (!x[2] && m === "GET") return ok(sigDetail(g));
    if (x[2] === "cancel" && m === "POST") { if (g.status !== "pending") return fail(409, "signature_closed", "This request is closed."); g.status = "cancelled"; g.reason = String(body(req).reason ?? ""); return ok(sigDetail(g)); }
    if (x[2] === "remind" && m === "POST") return ok({ sent: 1 });
    if (x[2] === "certificate" && m === "GET") return g.status === "signed" ? ok(sigDetail(g)) : fail(409, "not_signed", "This document has not been signed.");
    if (x[2] === "download-url") return ok({ url: "http://localhost/mock-signature.png", expires_in: 300 });
  }
  if ((x = /^\/staff\/companies\/(\d+)\/compliance-history$/.exec(path))) {
    const id = Number(x[1]);
    const today = { date: "2026-01-10", score: 82, counts: {} };
    if (id % 2 === 0) return ok({ days: 90, current: today, points: [today], change: null, first_recorded: "2026-01-10", source: "snapshots", enough_history: false });
    const points = [60, 64, 70, 69, 75, 80, 82].map((score, i) => ({ date: `2025-12-${String(10 + i * 5).padStart(2, "0")}`, score, counts: {} }));
    return ok({ days: 90, current: today, points, change: 22, first_recorded: points[0]!.date, source: "snapshots", enough_history: true });
  }
  if (/^\/staff\/documents\/\d+\/remind$/.test(path) && m === "POST") return ok({ recipients: 1, sent: 1, already_sent_recently: false });
  if (path === "/staff/upsell/dismiss") { const k = String(body(req).key ?? req.query.get("key") ?? ""); if (m === "POST") state.dismissed.add(k); else state.dismissed.delete(k); return ok({ key: k, dismissed: m === "POST", until: null }); }
  if (path === "/staff/tasks" && m === "GET") { const done = req.query.get("status") === "done"; return ok(pageOf(state.tasks.filter((t) => !!t.done === done))); }
  if (path === "/staff/tasks" && m === "POST") {
    const b = body(req);
    if (!String(b.title ?? "").trim()) return fail(400, "validation_error", "Some fields are not valid.", { title: ["This field is required."] });
    const t = { id: state.tasks.length + 10, title: String(b.title), notes: String(b.notes ?? ""), due_date: (b.due_date as string) ?? null, overdue: false, done: false, done_at: null, assignee: { id: 2, name: "Fatima Al-Mansouri" }, created_by: { id: 2, name: "Fatima Al-Mansouri" }, request: (b.request as string) ?? null, company: null, individual: null, created_at: "2026-01-10T08:00:00Z" };
    state.tasks.unshift(t);
    return ok(t, 201);
  }
  if ((x = /^\/staff\/tasks\/(\d+)(?:\/(complete))?$/.exec(path))) {
    const t = state.tasks.find((q) => q.id === Number(x![1]));
    if (!t) return fail(404, "not_found", "Not found.");
    if (m === "DELETE") { state.tasks.splice(state.tasks.indexOf(t), 1); return { status: 204, body: null } as MockResponse; }
    if (x[2] === "complete") { t.done = !body(req).undo; t.done_at = t.done ? "2026-01-10T09:00:00Z" : null; return ok(t); }
    if (m === "PATCH") Object.assign(t, body(req));
    return ok(t);
  }
  if (path === "/staff/lifecycle" && m === "GET") {
    const stage = (id: string, kind: string, clients: number, prospects: number) => ({ id, kind, name: bi(id === "launch" ? "Launch" : "Employee onboarding", id === "launch" ? "الانطلاق" : "تعيين موظف"), clients, companies: kind === "company" ? clients : 0, prospects, our_fee_per_client_minor: 20000, unpriced_services: 1, potential_revenue_minor: prospects * 20000, orders: clients, services: [{ id: "hc-renew", name: bi("Health card renewal", "تجديد البطاقة الصحية"), our_fee_minor: 20000 }], basis: bi("Prospects times our own fees of the stage services that have one.", "العملاء المحتملون مضروبين برسومنا الخاصة بخدمات المرحلة التي لها رسوم.") });
    return ok({ currency: "QAR", include_demo: false, stages: [stage("launch", "company", 3, 7), stage("onboarding", "employee", 12, 5)], total_potential_revenue_minor: 240000 });
  }
  if (path === "/staff/lifecycle/campaigns" && m === "GET") { const st = req.query.get("stage"); return ok(pageOf(state.campaigns.filter((c) => !st || c.stage === st))); }
  if (path === "/staff/lifecycle/campaigns" && m === "POST") {
    const b = body(req);
    const c = { id: state.campaigns.length + 10, kind: String(b.kind), stage: String(b.stage), title: bi(String(b.title_en), String(b.title_ar || b.title_en)), body: bi(String(b.body_en), String(b.body_ar || b.body_en)), service: (b.service as string) ?? null, status: "draft", recipients: 0, sent_at: null, created_at: "2026-01-10T08:00:00Z", created_by: "Fatima Al-Mansouri" };
    state.campaigns.unshift(c);
    return ok(c, 201);
  }
  if ((x = /^\/staff\/lifecycle\/campaigns\/(\d+)\/send$/.exec(path)) && m === "POST") {
    const c = state.campaigns.find((q) => q.id === Number(x![1]));
    if (!c) return fail(404, "not_found", "Not found.");
    if (c.status === "sent") return fail(409, "campaign_sent", "This campaign was already sent.");
    if (body(req).dry_run) return ok({ dry_run: true, recipients: 4, companies: 3 });
    c.status = "sent"; c.recipients = 4; c.sent_at = "2026-01-10T09:00:00Z";
    return ok({ dry_run: false, recipients: 4, companies: 3 });
  }
  if ((x = /^\/staff\/partners\/(\d+)\/(remind|copied)$/.exec(path)) && m === "POST") {
    if (x[2] === "copied") { state.partnerCopies += 1; return ok({ recorded: true, referral_url: "http://localhost/p/al-dana", invite_text: bi("Join ProQatar with code al-dana.", "انضم إلى برو قطر بالرمز al-dana.") }, 201); }
    return ok({ kind: "invite_sent", channel: String(body(req).channel ?? "email"), delivery: "logged", partner: { id: Number(x[1]), referral_url: "http://localhost/p/al-dana", invite_text: bi("Join ProQatar with code al-dana.", "انضم إلى برو قطر بالرمز al-dana."), invites_sent: 1, reminders_sent: 0, link_copies: state.partnerCopies, text_copies: 0 } }, 201);
  }
  if (m === "GET" && path === "/staff/requests") {
    if (req.query.get("group") === "stage") {
      const board: Record<string, unknown[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
      for (const r of state.reqs) board[String(r.stage)]!.push(detail(r));
      return ok({ board, counts: Object.fromEntries(Object.entries(board).map(([k, v]) => [k, v.length])) });
    }
    return ok(pageOf(state.reqs.map(detail)));
  }
  if (m === "GET" && path === "/staff/requests/stuck") return ok(pageOf([]));
  if ((x = /^\/staff\/requests\/([^/]+)$/.exec(path)) && m === "GET") { const r = state.reqs.find((q) => q.ref === x![1]); return r ? ok(detail(r)) : fail(404, "not_found", "Not found."); }
  if ((x = /^\/staff\/requests\/([^/]+)\/(transition|notes|assign|priority|escalate)$/.exec(path)) && m === "POST") {
    const r = state.reqs.find((q) => q.ref === x![1]);
    if (!r) return fail(404, "not_found", "Not found.");
    const b = body(req);
    if (x[2] === "transition") {
      if (typeof b.stage === "number" && b.stage > 2 && r.docs.some((d) => d.status !== "approved" && d.status !== "waived")) return fail(409, "documents_not_approved", "Approve the required documents first.");
      if (typeof b.stage === "number") r.stage = b.stage;
      if (typeof b.status === "string" && b.status) r.status = b.status;
    }
    if (x[2] === "notes") r.notes.push({ id: r.notes.length + 1, body: String(b.body ?? ""), internal: !!b.internal });
    if (x[2] === "priority") r.priority = String(b.priority);
    if (x[2] === "assign") r.officer = b.officer ? { id: Number(b.officer), name: "Omar Haddad" } : null;
    return ok(detail(r));
  }
  if ((x = /^\/staff\/requests\/bulk\/(status|assign)$/.exec(path)) && m === "POST") { const b = body(req); for (const ref of (b.refs as string[]) ?? []) { const r = state.reqs.find((q) => q.ref === ref); if (r && typeof b.stage === "number") r.stage = b.stage; } return ok({ updated: ((b.refs as string[]) ?? []).length }); }
  if (path === "/staff/saved-views") return m === "GET" ? ok([]) : ok({ id: 1, ...body(req) }, 201);
  if ((x = /^\/staff\/document-requests\/(\d+)\/review$/.exec(path)) && m === "POST") {
    const b = body(req);
    for (const r of state.reqs) for (const d of r.docs) if (d.id === Number(x[1])) d.status = b.decision === "approved" ? "approved" : "rejected";
    return ok({ ok: true });
  }
  if (path === "/staff/document-requests") {
    const rows = state.reqs.flatMap((r) => r.docs.map((d) => ({ id: d.id, request: r.ref, update_id: null, document_type: "qid", name: d.name, required: true, source: "service", status: d.status, due_date: null, overdue: false, note: "", instructions: bi("", ""), subject: { employee_id: null, family_member_id: null, name: null }, current_file: d.file ? { id: d.id, name: "qid.pdf", size: 20480 } : null, rejection: null, waived_reason: null })));
    const st = req.query.get("status");
    return ok(pageOf(st ? rows.filter((r) => r.status === st) : rows));
  }
  if (path === "/rejection-reasons") return ok([{ code: "blur", name: bi("Image is blurred or cut off", "الصورة غير واضحة أو مقصوصة") }, { code: "wrong", name: bi("Wrong document uploaded", "تم رفع مستند خاطئ") }]);
  if ((x = /^\/staff\/document-files\/(\d+)\/url$/.exec(path))) return ok({ url: `http://localhost/mock-download/${x[1]}`, expires_in: 300 });

  if (path === "/staff/companies") return ok(pageOf(COMPANIES));
  if ((x = /^\/staff\/companies\/(\d+)$/.exec(path)) && m === "GET") {
    const c = COMPANIES.find((q) => q.id === Number(x![1]));
    if (!c) return fail(404, "not_found", "Not found.");
    return ok({ company: { id: c.id, name: c.name, plan: c.plan, since: c.since, city: c.city, assigned_officer: c.officer, registrations: { cr: { number: "CR-1001", expiry_date: "2027-03-01", days_left: 120, document_id: 1 }, licence: { number: "L-2002", expiry_date: "2026-12-20", days_left: 22, document_id: 2 } }, contact: { name: bi("Hamad Al-Kuwari", "حمد الكواري"), role: "Managing director", phone: "+974 5555 0123", email: "md@example.test" } }, row: c, notes: "", compliance: { score: c.compliance_score, fix: [{ kind: "expiring", document_type: "qid", document_name: bi("QID copy", "نسخة الهوية"), owner: "Ahmed Ibrahim", owner_ref: "employee:1", days_left: 9, document_id: 9, renewal_service: "rp-renew" }] }, employees: [{ id: 1, name: bi("Ahmed Ibrahim", "أحمد إبراهيم"), nationality: "Egypt", job_title: "Operations manager", department: "Operations", status: "active", lifecycle_phase: "renew" }], requests: state.reqs.slice(0, 3).map(detail), invoices: [{ number: "INV-0001", status: "paid", issued_on: "2026-01-01", due_date: null, request: "PQ-90001", fee_minor: 25000, gov_fee_minor: 5000, total_minor: 30000 }], radar: [{ document_id: 9, document_type: "qid", name: bi("QID copy", "نسخة الهوية"), owner: "Ahmed Ibrahim", employee_id: 1, family_member_id: null, expiry_date: "2026-12-05", days_left: 9, urgency: "d30", renewal_service: "rp-renew", renewable: true }], members: [{ id: 1, name: "Hamad Al-Kuwari", email: "hamad@example.test", role: "owner", active: true }] });
  }
  if (path === "/staff/expiry/radar") { const g: Record<string, typeof RADAR> = { expired: [], d7: [], d30: [], d60: [], d90: [] }; for (const r of RADAR) g[r.days_left < 0 ? "expired" : r.days_left <= 7 ? "d7" : r.days_left <= 30 ? "d30" : r.days_left <= 60 ? "d60" : "d90"]!.push(r); return ok({ count: RADAR.length, groups: g }); }
  if (path === "/staff/expiry/digest") return ok({ date: "2026-01-10", clients: [0, 1, 2].map((k) => ({ client: NAMES[k]!, type: "company", id: k + 1, phone: "+974 5555 01" + (20 + k), items: RADAR.filter((r) => r.client_id === k + 1 && r.days_left <= 30) })).filter((c) => c.items.length), documents: 5 });
  if (path === "/staff/message-templates") return ok([{ key: "canned_exp30", channel: "any", subject: bi("Renewal reminder (30 days)", "تذكير بالتجديد"), body: bi("Hello {name}, your {doc} expires {days}.", "مرحباً {name}، تنتهي {doc} {days}."), wa_template: bi("", "") }]);
  if (path === "/staff/workload") return ok([["Omar Haddad", "عمر حداد", 3, "officer", 18], ["Priya Nair", "بريا ناير", 4, "officer", 12], ["Khalid Al-Sulaiti", "خالد السليطي", 5, "officer", 26], ["Fatima Al-Mansouri", "فاطمة المنصوري", 2, "senior_officer", 7]].map(([en, ar, id, role, open]) => ({ id, name: bi(en as string, ar as string), role, open, capacity: 40, utilisation_pct: Math.round(((open as number) / 40) * 100), breaches: (open as number) > 20 ? 2 : 0, needs_docs: Math.round((open as number) / 3) })));
  if (path === "/staff/users") return ok([[2, "Fatima Al-Mansouri", "فاطمة المنصوري", "senior_officer"], [3, "Omar Haddad", "عمر حداد", "officer"], [4, "Priya Nair", "بريا ناير", "officer"], [5, "Khalid Al-Sulaiti", "خالد السليطي", "officer"], [6, "Demo Finance", "المالية", "finance"], [7, "Demo Manager", "المدير", "manager"], [1, "Demo Admin", "مدير النظام", "admin"]].map(([id, en, ar, role]) => ({ id, name: bi(en as string, ar as string), email: `${(en as string).split(" ")[0]!.toLowerCase()}@example.test`, role, active: true, capacity: 40, totp_enabled: id === 1, title: bi("Staff", "") })));
  if (path === "/staff/upsell") { const show = req.query.get("show_dismissed") === "1"; const items = COMPANIES.slice(0, 4).map((c) => ({ type: "renewal_without_request", key: `renewal_without_request:${c.id}`, dismissed: state.dismissed.has(`renewal_without_request:${c.id}`), company: c.name.en, company_id: c.id, documents: 3 + c.id, reason: bi(`${3 + c.id} documents expire within 30 days with no renewal request.`, `${3 + c.id} مستندات تنتهي خلال 30 يوماً دون طلب تجديد.`) })).filter((i) => show || !i.dismissed); return ok({ count: items.length, items }); }
  if (path === "/staff/partners") return ok(pageOf([["Al Dana Accounting", "accountant", "al-dana", 12, 8400, 2100], ["Qatar Legal Partners", "law_firm", "qlp", 7, 5200, 0], ["Corniche Properties", "landlord", "corniche", 3, 900, 450]].map(([n, type, code, clients, earned, pending], i) => ({ id: i + 1, name: bi(n as string, n as string), type, code, contact: { name: "Contact", email: `${code}@example.test`, phone: "" }, commission_pct: "10.0", status: "active", clients, earned_minor: (earned as number) * 100, pending_minor: (pending as number) * 100, referral_link: `/p/${code}`, referral_url: `http://localhost/p/${code}`, invite_text: bi(`Join ProQatar with code ${code}.`, `انضم إلى برو قطر بالرمز ${code}.`), invites_sent: 0, reminders_sent: 0, link_copies: 0, text_copies: 0 }))));
  if (path === "/staff/audit") return ok({ count: 30, next: null, previous: null, results: Array.from({ length: 30 }, (_, i) => ({ id: 30 - i, at: "2026-01-10T08:" + String(59 - i).padStart(2, "0") + ":00Z", actor: ["Fatima Al-Mansouri", "Omar Haddad", "Demo Admin"][i % 3], actor_id: 1, action: ["request.transition", "catalogue.fee_verified", "auth.login", "update.published"][i % 4], entity_type: "Request", entity_id: String(100 + i), summary: bi("", ""), company_id: null, metadata: {}, ip: "127.0.0.1" })) });
  if (path === "/staff/inquiries") return ok(pageOf([]));
  if (path === "/staff/reports/revenue") return ok({ months: [], by_service: [] });
  if (path === "/staff/fee-ledger/summary") return ok({ held_minor: 128000, paid_out_minor: 45000, reconciled_minor: 90000, refunded_minor: 0, no_receipt: 3, currency: "QAR" });
  if (path === "/staff/fee-ledger") return ok(pageOf(Array.from({ length: 8 }, (_, i) => ({ id: i + 1, client: NAMES[i]!, request: `PQ-900${String(i + 1).padStart(2, "0")}`, authority: ["MOI", "MOCI", "MOPH", "QCC"][i % 4], amount_minor: 5000 * (i + 1), paid_out_minor: i % 3 === 1 ? 5000 * (i + 1) : 0, difference_minor: 0, status: ["held", "paid_out", "reconciled"][i % 3], receipt_url: i % 3 === 0 ? null : "http://localhost/receipt", paid_out_at: null, reconciled_at: null, note: "", invoice: `INV-00${i + 1}`, created_at: "2026-01-02T08:00:00Z" }))));
  if (/^\/invoices\/[^/]+$/.test(path)) return ok({ number: decodeURIComponent(path.split("/")[2]!), lines: [{ id: 501, kind: "service_fee", description: bi("Service fee", "رسوم الخدمة"), amount_minor: 25000 }, { id: 502, kind: "gov_fee", description: bi("Government fee", "رسوم حكومية"), amount_minor: 5000 }] });
  if (/^\/staff\/invoice-lines\/\d+\/receipt$/.test(path)) return ok({ id: 1, status: "paid_out" });
  if (path === "/staff/invoices" || path === "/staff/payments") return ok(pageOf([]));
  if (path === "/staff/topups") return ok(pageOf(state.topups.filter((t) => t.status === (req.query.get("status") ?? "pending"))));
  if ((x = /^\/staff\/topups\/(\d+)\/(confirm|reject)$/.exec(path)) && m === "POST") { const t = state.topups.find((q) => q.id === Number(x![1])); if (!t) return fail(404, "not_found", "Not found."); t.status = x[2] === "confirm" ? "confirmed" : "rejected"; return ok(t); }

  if (path === "/staff/catalogue/verification/stats") return ok({ fees: { total: 2, verified: state.verified ? 1 : 0, stale: 0 }, documents: { total: 1, verified: 0, stale: 0 }, services: { total: 1, verified: 0, stale: 0 }, by_confidence: { unverified: 1, low: 1, medium: 0, high: 1 }, price_status: { to_confirm: 1, indicative: 1 }, stale_after_days: 90 });
  if (path === "/staff/catalogue/verification/queue") return ok(pageOf(state.verified ? [] : [{ type: "fee", id: 1, service: "hc-renew", service_name: bi("Health card renewal", "تجديد البطاقة الصحية"), category: "health", authority: "MOPH", popular: true, version: 1, label: "Non-Qatari adult", amount_minor: 10000, confidence: "low", needs_verification: ["Confirm the amount with the authority"], confidence_reason: "", source: null, sources: [{ url: "https://example.gov.qa/fees", title: "Official fee page" }], last_verified_at: null, stale: false, verified: false }]));
  if (path === "/staff/catalogue/verification/confirm" && m === "POST") { state.verified = true; return ok({ ok: true }); }
  if (path === "/staff/catalogue/verification/correct" && m === "POST") { const b = body(req); if (!b.source_url && !b.note) return fail(400, "validation_error", "Some fields are not valid.", { note: ["A correction needs a source link or a note."] }); state.verified = true; return ok({ ok: true }); }
  if (path === "/staff/catalogue/bundles") return ok([{ id: "launch", icon: "building", name: bi("Launch Pack", "باقة الانطلاق"), discount_pct: 0, days: { min: null, max: null }, active: true, items: ["trade-name", "cr-llc", "cl-new"] }, { id: "hire", icon: "briefcase", name: bi("New employee onboarding", "باقة تعيين موظف"), discount_pct: 0, days: { min: null, max: null }, active: true, items: ["work-visa", "hc-new", "rp-new"] }]);
  if (/^\/staff\/catalogue\/services\/[^/]+\/our-fee$/.test(path) && m === "PUT") return ok({ ok: true });

  if (path === "/staff/updates" && m === "GET") return ok(pageOf(state.updates));
  if (path === "/staff/updates" && m === "POST") { const b = body(req); const u = { id: state.updates.length + 1, title: b.title, body: b.body, authority: { code: b.authority, name: bi(String(b.authority), String(b.authority)) }, reference_no: b.reference_no ?? null, source_url: null, type: b.update_type, severity: b.severity, status: "draft", published_at: null, effective_date: b.effective_date, client_deadline: b.client_deadline, is_public: !!b.is_public, attachment_url: null, services: ((b.changes as { service: string }[]) ?? []).map((c) => c.service), changes: b.changes ?? [], confidence: "unverified", sources: [], needs_verification: [], origin: "staff", audience: b.audience ?? [], renewal_window_days: 90, reopen_open_requests: false, superseded_by: null, withdrawn_reason: null, fanout_completed_at: null, created_at: "2026-01-10T00:00:00Z" }; state.updates.unshift(u); return ok(u, 201); }
  if ((x = /^\/staff\/updates\/(\d+)\/(impact|tracker|publish|withdraw|remind)$/.exec(path))) {
    const u = state.updates.find((q) => q.id === Number(x![1]));
    if (!u) return fail(404, "not_found", "Not found.");
    if (x[2] === "impact") return ok({ services: u.services, audience: ["open_requests"], renewal_window_days: 90, counts: { open_requests: 1, clients_with_open_requests: 1, upcoming_renewals: 0, clients_with_renewals: 0, past_users: 0, clients_selected: 1 }, clients: [{ type: "company", id: 1, name: "Test Company", open_requests: ["PQ-90001"], renewals: [], past_user: false }], renewals: [] });
    if (x[2] === "tracker") return ok({ update: u.id, status: u.status, deadline: u.client_deadline, totals: { requested: 1, uploaded: 0, under_review: 0, approved: 0, rejected: 0, waived: 0, overdue: 0 }, clients: [], clients_complete: 0, clients_total: 1 });
    if (x[2] === "publish") { u.status = "published"; return ok(u); }
    if (x[2] === "withdraw") { u.status = "withdrawn"; return ok(u); }
    return ok({ ok: true });
  }
  if ((x = /^\/staff\/updates\/(\d+)$/.exec(path))) { const u = state.updates.find((q) => q.id === Number(x![1])); if (!u) return fail(404, "not_found", "Not found."); if (m === "PATCH") Object.assign(u, body(req)); return ok(u); }

  if (path === "/staff/setup-checklist") {
    const done = !!state.business.configured;
    const items = [{ key: "business_profile", done, label: bi("Business profile", "بيانات المنشأة") }, { key: "card_provider", done: false, label: bi("Card payment provider", "مزود الدفع بالبطاقات") }];
    return ok({ items, ready: false, done: items.filter((i) => i.done).length, total: items.length });
  }
  if (path === "/staff/business") {
    if (m === "PATCH") { const b = body(req); Object.assign(state.business, { legal_name: bi(String(b.legal_name_en ?? ""), String(b.legal_name_ar ?? "")), trade_name: bi(String(b.trade_name_en ?? ""), String(b.trade_name_ar ?? "")), phone: b.phone || null, email: b.email || null, whatsapp: b.whatsapp || null }); state.business.configured = !!(b.legal_name_en && b.phone && b.email); state.business.missing = state.business.configured ? [] : ["phone"]; }
    return ok(state.business);
  }
  if (path === "/staff/policies") return m === "GET" ? ok([]) : ok({ id: 1, kind: "privacy", version: 1 }, 201);
  if (path === "/staff/integrations") return ok([]);
  if (path === "/staff/payment-policy") return ok([]);
  if (path === "/staff/demo") return ok({ demo_mode: state.demo, demo_allowed: true, counts: { users: 4, companies: 1, individuals: 1, records: 100 }, records_by_model: { "requests_app.request": 2 } });
  if (path === "/staff/demo/purge" && m === "POST") { if (!body(req).dry_run) state.demo = false; return ok({ dry_run: !!body(req).dry_run }); }
  if (path === "/staff/demo/load" && m === "POST") { state.demo = true; return ok({ ok: true }); }
  if (path === "/auth/roles") return ok({ "staff:officer": ["staff.access"], "staff:admin": ["staff.access", "staff.users.manage"] });
  return null;
}
