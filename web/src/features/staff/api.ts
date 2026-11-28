import { api, buildUrl } from "@/lib/api/client";
import { tokenStore } from "@/lib/auth/token-store";
import type { Localized } from "@/lib/i18n/config";

/** Staff console endpoints (API_CONTRACT.md sections 6-14). Every function maps one endpoint; screens use these through TanStack Query. */

export interface Paged<T> { count: number; next: string | null; previous: string | null; results: T[] }
export type Bi = Localized;
const list = <T,>(p: Paged<T> | T[]): T[] => (Array.isArray(p) ? p : p.results ?? []);
type Q = Record<string, string | number | boolean | undefined | null>;
const J = (body?: unknown) => ({ body: body ?? {} });
const DEMO: Q = {};
/** Staff lists hide demo rows by default; when the system is in demo mode the console shows them. */
export function setIncludeDemo(on: boolean) { if (on) DEMO.include_demo = 1; else delete DEMO.include_demo; }
const withDemo = (q?: Q): Q => ({ ...DEMO, ...(q ?? {}) });

/* ---------- requests ---------- */
export interface StageDef { n: number; label: Bi }
export interface StaffRequest {
  ref: string;
  service: { id: string; name: Bi; authority: string; category: string } | null;
  bundle: { id: string; name: Bi } | null;
  owner: { type: string; id: number; name: string };
  stage: number; stages: StageDef[]; status: string; priority: string; progress: number;
  officer: { id: number; name: string; name_ar?: string } | null;
  opened_at: string; eta_date: string | null; sla_due_date: string | null; sla_breached: boolean; closed_at: string | null;
  note: string; on_hold_reason: string; escalated: boolean; stuck: boolean; open_documents: number; time_spent_minutes: number; version: number;
  fees: { fee_minor: number; gov_fee_minor: number; discount_minor: number; total_minor: number; currency: string; gov_fee_at_cost: boolean };
  approval: { status: string };
  items: { service: string; name?: Bi; stage?: number; status?: string }[];
  subjects: { name?: string; employee_id?: number | null; family_member_id?: number | null }[];
}
export interface HistoryEvent { kind: string; from_stage: number | null; to_stage: number | null; from_status: string; to_status: string; note: string; at: string; by: string | null }
export interface DocSlot {
  id: number; request: string | null; update_id: number | null; document_type: string; name: Bi; required: boolean; source: string; status: string;
  due_date: string | null; overdue: boolean; note: string; instructions: Bi; subject: { name: string | null; employee_id: number | null; family_member_id: number | null };
  current_file: { id: number; name: string; size: number; content_type?: string; uploaded_at?: string } | null;
  rejection: { reason: string; text: string } | null; waived_reason: string | null; client?: string; owner?: string;
}
export interface StaffMessage { id: number; body: string; internal: boolean; author: string; created_at: string; direction?: string }
export interface StaffRequestDetail extends StaffRequest {
  history: HistoryEvent[]; documents: DocSlot[]; invoices: { number: string; status: string; total_minor: number; issued_on: string }[];
  messages: StaffMessage[]; internal_messages?: StaffMessage[]; checklist: DocSlot[]; canned_replies: { key: string; title: Bi; body: Bi }[];
  delivery?: { status: string; courier_name: string; courier_phone: string; address: string; scheduled_for: string | null; method?: string } | null;
  fee_lines?: { id: number; kind: string; label: Bi | string; amount_minor: number; receipt_url?: string | null; paid_minor?: number }[];
}
export interface BoardResponse { board: Record<string, StaffRequest[]>; counts: Record<string, number> }
export interface RequestFilters { stage?: number; authority?: string; officer?: number | string; category?: string; company?: number | string; status?: string; priority?: string; mine?: boolean; unassigned?: boolean; breached?: boolean; stuck?: boolean; q?: string; page_size?: number; page?: number }
const rq = (f: RequestFilters = {}): Q => ({ ...f, mine: f.mine ? 1 : undefined, unassigned: f.unassigned ? 1 : undefined, breached: f.breached ? 1 : undefined, stuck: f.stuck ? 1 : undefined } as Q);
export const getBoard = (f: RequestFilters, signal?: AbortSignal) => api<BoardResponse>("/staff/requests/", { query: withDemo({ ...rq(f), group: "stage" }), signal });
export const listRequests = (f: RequestFilters, signal?: AbortSignal) => api<Paged<StaffRequest>>("/staff/requests/", { query: withDemo({ page_size: 200, ...rq(f) }), signal });
export const getRequest = (ref: string, signal?: AbortSignal) => api<StaffRequestDetail>(`/staff/requests/${encodeURIComponent(ref)}/`, { signal });
export interface TransitionBody { stage?: number; status?: string; note?: string; client_note?: string; item?: number }
export const transition = (ref: string, b: TransitionBody) => api<StaffRequestDetail>(`/staff/requests/${ref}/transition/`, { method: "POST", ...J(b) });
export const assign = (ref: string, officer: number | null) => api(`/staff/requests/${ref}/assign/`, { method: "POST", ...J({ officer }) });
export const escalate = (ref: string, note: string) => api(`/staff/requests/${ref}/escalate/`, { method: "POST", ...J({ note }) });
export const setPriority = (ref: string, priority: string) => api(`/staff/requests/${ref}/priority/`, { method: "POST", ...J({ priority }) });
export const addNote = (ref: string, b: { body: string; internal?: boolean; minutes?: number }) => api(`/staff/requests/${ref}/notes/`, { method: "POST", ...J(b) });
export const putDelivery = (ref: string, b: Record<string, unknown>) => api(`/staff/requests/${ref}/delivery/`, { method: "PUT", ...J(b) });
export const requestDocument = (ref: string, b: { document_type: string; note?: string; due_date?: string; employee_id?: number }) => api(`/staff/requests/${ref}/document-requests/`, { method: "POST", ...J(b) });
export const bulkRequests = (action: "status" | "assign", b: { refs: string[]; stage?: number; status?: string; officer?: number }) => api<{ updated?: number }>(`/staff/requests/bulk/${action}/`, { method: "POST", ...J(b) });
export const listStuck = (signal?: AbortSignal) => api<Paged<StaffRequest> | StaffRequest[]>("/staff/requests/stuck/", { query: withDemo(), signal }).then(list);
export interface SavedView { id: number; name: string; filters: Record<string, unknown> }
export const listSavedViews = () => api<Paged<SavedView> | SavedView[]>("/staff/saved-views/").then(list);
export const saveView = (b: { name: string; filters: Record<string, unknown> }) => api<SavedView>("/staff/saved-views/", { method: "POST", ...J(b) });
export const deleteView = (id: number) => api(`/staff/saved-views/${id}/`, { method: "DELETE" });

/* ---------- documents review ---------- */
export interface RejectionReason { code: string; name: Bi }
export const listReview = (q: { status?: string; page_size?: number; q?: string } = {}, signal?: AbortSignal) => api<Paged<DocSlot>>("/staff/document-requests/", { query: withDemo({ page_size: 100, ...q }), signal });
export const reviewDocument = (id: number, b: { decision: "approved" | "rejected"; reason_code?: string; reason_text?: string }) => api(`/staff/document-requests/${id}/review/`, { method: "POST", ...J(b) });
export const waiveDocument = (id: number, reason: string) => api(`/staff/document-requests/${id}/waive/`, { method: "POST", ...J({ reason }) });
export const fileUrl = (id: number) => api<{ url: string; expires_in: number }>(`/staff/document-files/${id}/url/`);
export const rejectionReasons = () => api<RejectionReason[] | Paged<RejectionReason>>("/rejection-reasons/").then(list);

/* ---------- companies, individuals ---------- */
export interface CompanyRow { id: number; name: Bi; plan: string; city: string; since: string; is_demo?: boolean; employees: number; open_requests: number; next_expiry: { date: string; days_left: number; document_type: string } | null; outstanding_minor: number; officer: { id: number; name: string } | null; compliance_score: number }
export const listCompanies = (q: { q?: string; plan?: string; officer?: number | string; min_score?: number; max_score?: number; ordering?: string; page_size?: number } = {}, signal?: AbortSignal) => api<Paged<CompanyRow>>("/staff/companies/", { query: withDemo({ page_size: 200, ...q }), signal });
export interface Company360 {
  company: { id: number; name: Bi; plan: string; since: string; city: string; assigned_officer: { id: number; name: string } | null; registrations: Record<string, { number: string; expiry_date: string | null; days_left: number | null; document_id?: number }>; contact?: Record<string, string> | null; [k: string]: unknown };
  row: CompanyRow; notes: string; compliance: { score: number; fix: { kind: string; document_type: string; document_name: Bi; owner: string; days_left: number; document_id: number; renewal_service: string | null }[]; counts?: Record<string, number> };
  employees: { id: number; name: Bi; nationality: string; job_title: string; department: string; status: string; lifecycle_phase: string; next_expiry?: { date: string; days_left: number } | null }[];
  requests: StaffRequest[]; invoices: { number: string; status: string; issued_on: string; due_date: string | null; request: string | null; fee_minor: number; gov_fee_minor: number; total_minor: number }[];
  radar: RadarItem[]; members: { id: number; name: string; email: string; role: string; active: boolean }[];
}
export const getCompany = (id: number | string, signal?: AbortSignal) => api<Company360>(`/staff/companies/${id}/`, { signal });
export const patchCompany = (id: number | string, b: Record<string, unknown>) => api(`/staff/companies/${id}/`, { method: "PATCH", ...J(b) });
export const bulkAssignCompanies = (officer: number, companies: number[]) => api(`/staff/companies/bulk-assign/`, { method: "POST", ...J({ officer, companies }) });
export const listIndividuals = (signal?: AbortSignal) => api<Paged<Record<string, unknown>>>("/staff/individuals/", { query: withDemo({ page_size: 100 }), signal });

/* ---------- expiry radar ---------- */
export interface RadarItem { document_id: number; document_type: string; name: Bi; owner: string; employee_id: number | null; family_member_id: number | null; expiry_date: string; days_left: number; urgency: string; renewal_service: string | null; renewable: boolean; client?: string; client_type?: string; client_id?: number }
export const getRadar = (q: { within_days?: number; company?: number | string } = {}, signal?: AbortSignal) => api<{ count: number; groups: Record<string, RadarItem[]> }>("/staff/expiry/radar/", { query: withDemo(q), signal });
export interface DigestClient { client: string; type: string; id: number; phone: string | null; items: RadarItem[] }
export const getDigest = (signal?: AbortSignal) => api<{ date: string; clients: DigestClient[]; documents: number }>("/staff/expiry/digest/", { query: withDemo(), signal });
export interface MessageTemplate { key: string; subject: Bi; body: Bi; channel?: string }
export const listTemplates = () => api<Paged<MessageTemplate> | MessageTemplate[]>("/staff/message-templates/").then(list);
export const renewDocument = (documentId: number) => api<StaffRequest>(`/expiry/${documentId}/renew/`, { method: "POST", ...J({}) });

/* ---------- money ---------- */
export interface LedgerRow { id: number; client: string; request: string | null; authority: string; amount_minor: number; paid_out_minor: number; difference_minor: number; status: string; receipt_url: string | null; paid_out_at: string | null; reconciled_at: string | null; note: string; invoice: string | null; created_at: string }
export interface LedgerSummary { held_minor: number; paid_out_minor: number; reconciled_minor: number; refunded_minor: number; no_receipt: number; currency: string }
export const getLedger = (q: { status?: string; authority?: string } = {}, signal?: AbortSignal) => api<Paged<LedgerRow>>("/staff/fee-ledger/", { query: withDemo({ page_size: 200, ...q }), signal });
export const getLedgerSummary = (signal?: AbortSignal) => api<LedgerSummary>("/staff/fee-ledger/summary/", { query: withDemo(), signal });
export const reconcileLedger = (id: number, b: { note?: string } = {}) => api(`/staff/fee-ledger/${id}/reconcile/`, { method: "POST", ...J(b) });
export const ledgerCsvUrl = () => "/staff/fee-ledger/";
export interface InvoiceLineRef { id: number; kind: string; description: Bi | string; amount_minor: number; receipt_url?: string | null }
/** Invoice lines (with their ids) of one invoice: the ledger rows only carry the invoice number, the receipt endpoint wants the line id. */
export const getInvoiceLines = (number: string, signal?: AbortSignal) => api<{ number: string; lines: InvoiceLineRef[] }>(`/invoices/${encodeURIComponent(number)}/`, { signal });
export const uploadReceipt = (lineId: number, file: File, paidMinor: number) => { const f = new FormData(); f.append("receipt", file); f.append("file", file); f.append("paid_minor", String(paidMinor)); return api(`/staff/invoice-lines/${lineId}/receipt/`, { method: "POST", form: f }); };
export interface TopUp { id: number; owner?: { name?: string } | string; client?: string; amount_minor: number; status: string; method?: string; reference_note?: string; created_at: string; proof_url?: string | null; reject_reason?: string | null }
export const listTopups = (q: { status?: string } = {}, signal?: AbortSignal) => api<Paged<TopUp>>("/staff/topups/", { query: withDemo({ page_size: 100, ...q }), signal });
export const topupAction = (id: number, action: "confirm" | "reject", note?: string) => api(`/staff/topups/${id}/${action}/`, { method: "POST", ...J(note ? { note } : {}) });
export interface StaffPayment { refunded_minor?: number; refundable_minor?: number; refundable?: boolean; provider?: string; id: number; invoice?: string; method: string; status: string; amount_minor: number; reference_note?: string; created_at: string; client?: string; owner?: { name?: string } | string; proof_url?: string | null }
export const listPayments = (q: { status?: string; refundable?: number } = {}, signal?: AbortSignal) => api<Paged<StaffPayment>>("/staff/payments/", { query: withDemo({ page_size: 100, ...q }), signal });
export const paymentAction = (id: number, action: "confirm" | "reject" | "refund", b: Record<string, unknown> = {}) => api(`/staff/payments/${id}/${action}/`, { method: "POST", ...J(b) });
export const reconcilePayments = () => api(`/staff/payments/reconcile/`, { method: "POST", ...J({}) });
export interface StaffInvoice { number: string; status: string; currency: string; issued_on: string; due_date: string | null; paid_at: string | null; owner: { type: string; name: string }; request: string | null; fee_minor: number; gov_fee_minor: number; discount_minor: number; total_minor: number }
export const listInvoices = (q: { status?: string } = {}, signal?: AbortSignal) => api<Paged<StaffInvoice>>("/staff/invoices/", { query: withDemo({ page_size: 100, ...q }), signal });
export const getRevenue = (signal?: AbortSignal) => api<{ months: { month: string; total_minor: number; fee_minor?: number; gov_fee_minor?: number }[]; by_service: { service: string; name?: Bi; total_minor: number }[] }>("/staff/reports/revenue/", { query: withDemo(), signal });
export const getSla = (signal?: AbortSignal) => api<{ officers: { name: string; on_time_pct: number | null }[]; open: number; breached_open: string[]; on_time_pct: number | null }>("/staff/reports/sla/", { query: withDemo(), signal });

/* ---------- catalogue admin ---------- */
export interface CatService {
  id: string; category: string; authority: { code: string; en: string; ar: string }; co: boolean; pe: boolean; popular: boolean; active: boolean; flow: string; name: Bi; official_name?: Bi; lifecycle_status: string; status_note?: string;
  our_fee: { amount_minor: number | null; status: string; quote_required: boolean }; gov_fee: { estimate_minor: number | null; status: string; policy: string; to_be_confirmed: boolean }; days: { min: number | null; max: number | null; status: string }; version: number;
  verification?: { confidence: string; needs_verification: string[]; last_verified_at: string | null; verified_by: string | null; stale: boolean };
  documents?: { id: number; document_type: string; name: Bi; required: boolean; instructions?: Bi; source?: { url?: string; title?: string } | null; confidence?: string; last_verified_at?: string | null; stale?: boolean }[];
  government_fees?: { id: number; label: Bi | string; amount_minor: number | null; unit?: string; conditions?: string; to_be_confirmed: boolean; source?: { url?: string; title?: string } | null; confidence?: string; last_verified_at?: string | null; verified_by?: string | null; stale?: boolean }[];
  description?: Bi; sources?: { url: string; title?: string; type?: string }[];
}
export const listCatalogueServices = (signal?: AbortSignal) => api<Paged<CatService>>("/catalogue/services/", { query: { page_size: 200 }, signal }).then((p) => p.results);
export const getCategories = (signal?: AbortSignal) => api<{ id: string; name: Bi; icon?: string }[] | Paged<{ id: string; name: Bi; icon?: string }>>("/catalogue/categories/", { anonymous: true, signal }).then(list);
export const getCatalogueService = (slug: string, signal?: AbortSignal) => api<CatService>(`/catalogue/services/${slug}/`, { signal });
export const patchService = (slug: string, b: Record<string, unknown>) => api(`/staff/catalogue/services/${slug}/`, { method: "PATCH", ...J(b) });
export const createVersion = (slug: string, b: Record<string, unknown>) => api(`/staff/catalogue/services/${slug}/versions/`, { method: "POST", ...J(b) });
export const putOurFee = (slug: string, fee_minor: number | null) => api(`/staff/catalogue/services/${slug}/our-fee/`, { method: "PUT", ...J({ fee_minor }) });
export interface CatBundle { id: string; icon?: string; name: Bi; discount_pct: number; active: boolean; items: string[]; days?: { min: number | null; max: number | null }; estimate?: { fee_minor: number; gov_fee_minor: number; discount_minor: number; total_minor: number; gov_fee_to_confirm: boolean; fee_to_confirm: boolean } }
export const listBundles = (signal?: AbortSignal) => api<CatBundle[] | Paged<CatBundle>>("/staff/catalogue/bundles/", { signal }).then(list);
export const saveBundle = (slug: string | null, b: Record<string, unknown>) => slug ? api(`/staff/catalogue/bundles/${slug}/`, { method: "PATCH", ...J(b) }) : api(`/staff/catalogue/bundles/`, { method: "POST", ...J(b) });
export interface Lifecycles { company: { id: string; name: Bi; services: string[] }[]; employee: { id: string; name: Bi; services: string[] }[] }
export const getLifecycles = (signal?: AbortSignal) => api<Lifecycles>("/catalogue/lifecycles/", { signal });
export const getModules = (signal?: AbortSignal) => api<unknown>("/catalogue/modules/", { signal });
export interface VerifyItem { type: string; id: number; service: string; service_name: Bi; category: string; authority: string; popular: boolean; version: number; label: string; amount_minor: number | null; confidence: string; needs_verification: string[]; confidence_reason: string; source: { url?: string; title?: string } | null; sources: { url: string; type?: string; title?: string; retrieved_on?: string }[]; last_verified_at: string | null; stale: boolean; verified: boolean; verified_by?: string | null }
export interface VerifyStats { fees: { total: number; verified: number; stale: number }; documents: { total: number; verified: number; stale: number }; services: { total: number; verified: number; stale: number }; by_confidence: Record<string, number>; price_status: Record<string, number>; stale_after_days: number }
export const getVerifyQueue = (q: { type?: string; confidence?: string; category?: string; authority?: string; stale?: boolean; include_verified?: boolean; page?: number; page_size?: number }, signal?: AbortSignal) => api<Paged<VerifyItem>>("/staff/catalogue/verification/queue/", { query: { ...q, stale: q.stale ? 1 : undefined, include_verified: q.include_verified ? 1 : undefined, page_size: q.page_size ?? 25 }, signal });
export const getVerifyStats = (signal?: AbortSignal) => api<VerifyStats>("/staff/catalogue/verification/stats/", { signal });
export const verifyConfirm = (b: { type: string; id: number; source_url?: string; source_type?: string; note?: string }) => api("/staff/catalogue/verification/confirm/", { method: "POST", ...J(b) });
export const verifyCorrect = (b: Record<string, unknown>) => api("/staff/catalogue/verification/correct/", { method: "POST", ...J(b) });

/* ---------- government updates ---------- */
export interface UpdateChange { service: string; fee_minor?: number | null; gov_fee_estimate_minor?: number | null; days_min?: number | null; days_max?: number | null; extra_step?: Bi | null; blocks_progress: boolean; suspended: boolean; version?: number | null; documents: { document_type: string; action: "add" | "remove"; required: boolean; instructions: Bi }[] }
export interface GovUpdate {
  id: number; title: Bi; body: Bi; authority: { code: string; name: Bi } | null; reference_no: string | null; source_url: string | null; type: string; severity: string; status: string; published_at: string | null; effective_date: string | null; client_deadline: string | null; is_public: boolean;
  attachment_url: string | null; services: string[]; changes: UpdateChange[]; confidence: string; sources: { url: string; type?: string; title?: string; retrieved_on?: string }[]; needs_verification: string[]; origin: string; audience: string[]; renewal_window_days: number; reopen_open_requests: boolean; superseded_by: number | null; withdrawn_reason: string | null; fanout_completed_at: string | null; created_at: string;
}
export const listUpdates = (q: { status?: string; authority?: string } = {}, signal?: AbortSignal) => api<Paged<GovUpdate>>("/staff/updates/", { query: { page_size: 100, ...q }, signal });
export const getUpdate = (id: number | string, signal?: AbortSignal) => api<GovUpdate>(`/staff/updates/${id}/`, { signal });
export const saveUpdate = (id: number | null, body: Record<string, unknown>, attachment?: File | null) => {
  // The circular is stored privately; the API accepts it with the JSON payload when the update is created.
  if (attachment && !id) { const f = new FormData(); f.append("payload", JSON.stringify(body)); f.append("attachment", attachment); return api<GovUpdate>("/staff/updates/", { method: "POST", form: f }); }
  return api<GovUpdate>(id ? `/staff/updates/${id}/` : "/staff/updates/", { method: id ? "PATCH" : "POST", body });
};
export const deleteUpdate = (id: number) => api(`/staff/updates/${id}/`, { method: "DELETE" });
export interface Impact { services: string[]; audience: string[]; renewal_window_days: number; counts: Record<string, number>; clients: { type: string; id: number; name: string; open_requests: string[]; renewals: number[]; past_user: boolean }[]; renewals: { document_id: number; owner: string; document_type: string; expiry_date: string }[] }
export const getImpact = (id: number, audience: string[], window_days: number, signal?: AbortSignal) => api<Impact>(`/staff/updates/${id}/impact/`, { query: { audience: audience.join(","), window_days }, signal });
export const publishUpdate = (id: number, b: { audience: string[]; window_days?: number; reopen_open_requests?: boolean }) => api<GovUpdate>(`/staff/updates/${id}/publish/`, { method: "POST", ...J(b) });
export const withdrawUpdate = (id: number, reason: string) => api(`/staff/updates/${id}/withdraw/`, { method: "POST", ...J({ reason }) });
export const supersedeUpdate = (id: number, superseded_by: number) => api(`/staff/updates/${id}/supersede/`, { method: "POST", ...J({ superseded_by }) });
export const remindUpdate = (id: number, only_overdue?: boolean) => api(`/staff/updates/${id}/remind/`, { method: "POST", ...J({ only_overdue: !!only_overdue }) });
export interface Tracker { update: number; status: string; deadline: string | null; totals: Record<string, number>; clients: { type: string; id: number; name: string; requests: Record<string, { id: number; document_type: string; status: string; due_date: string | null; overdue: boolean }[]>; overdue: number; complete: boolean }[]; clients_complete: number; clients_total: number }
export const getTracker = (id: number, signal?: AbortSignal) => api<Tracker>(`/staff/updates/${id}/tracker/`, { signal });
export const listDocumentTypes = (signal?: AbortSignal) => api<{ code: string; name: Bi }[] | Paged<{ code: string; name: Bi }>>("/catalogue/document-types/", { query: { page_size: 200 }, signal }).then(list);
export const listAuthorities = (signal?: AbortSignal) => api<{ code: string; en: string; ar: string }[] | Paged<{ code: string; en: string; ar: string }>>("/catalogue/authorities/", { signal }).then(list);

/* ---------- team, upsell, partners, audit ---------- */
export interface Workload { id: number; name: Bi; role: string; open: number; capacity: number; utilisation_pct: number; breaches: number; needs_docs: number }
export const getWorkload = (signal?: AbortSignal) => api<Workload[]>("/staff/workload/", { query: withDemo(), signal });
export interface StaffUser { id: number; name: Bi; email: string; role: string; active: boolean; capacity: number; totp_enabled: boolean; title: Bi }
export const listStaffUsers = (signal?: AbortSignal) => api<StaffUser[] | Paged<StaffUser>>("/staff/users/", { signal }).then(list);
export const createStaffUser = (b: Record<string, unknown>) => api<StaffUser>("/staff/users/", { method: "POST", ...J(b) });
export const patchStaffUser = (id: number, b: Record<string, unknown>) => api<StaffUser>(`/staff/users/${id}/`, { method: "PATCH", ...J(b) });
export interface UpsellItem { type: string; company: string; company_id: number; documents?: number; reason: Bi; key?: string; dismissed?: boolean; [k: string]: unknown }
export const getUpsell = (showDismissed = false, signal?: AbortSignal) => api<{ count: number; items: UpsellItem[] }>("/staff/upsell/", { query: withDemo({ show_dismissed: showDismissed ? 1 : undefined }), signal });
/** Hide a suggestion for this staff member (server side, API_CONTRACT 17.10); `days` 1-365, omitted = until undone. */
export const dismissUpsell = (key: string, days?: number) => api<{ key: string; dismissed: boolean; until: string | null }>("/staff/upsell/dismiss/", { method: "POST", ...J({ key, ...(days ? { days } : {}) }) });
export const undoDismissUpsell = (key: string) => api<{ key: string; dismissed: boolean }>("/staff/upsell/dismiss/", { method: "DELETE", query: { key } });
export interface Partner extends PartnerInvite { id: number; name: Bi; type: string; code: string; contact: { name: string; email: string; phone: string }; commission_pct: string; status: string; clients: number; earned_minor: number; pending_minor: number; referral_link: string; commissions?: { id: number; invoice?: string | null; amount_minor: number; status: string; client?: string }[] }
export const listPartners = (signal?: AbortSignal) => api<Paged<Partner>>("/staff/partners/", { signal });
export const savePartner = (id: number | null, b: Record<string, unknown>) => api<Partner>(id ? `/staff/partners/${id}/` : "/staff/partners/", { method: id ? "PATCH" : "POST", ...J(b) });
export const getPartner = (id: number, signal?: AbortSignal) => api<Partner & { commissions: { id: number; invoice: string | null; amount_minor: number; status: string }[] }>(`/staff/partners/${id}/`, { signal });
export const payCommission = (id: number) => api(`/staff/commissions/${id}/pay/`, { method: "POST", ...J({}) });
export interface AuditEntry { id: number; at: string; actor: string; actor_id: number | null; action: string; entity_type: string; entity_id: string; summary: Bi; company_id: number | null; metadata: Record<string, unknown>; ip: string }
export const listAudit = (q: { q?: string; actor?: string; action?: string; entity_type?: string; page?: number; page_size?: number }, signal?: AbortSignal) => api<Paged<AuditEntry>>("/staff/audit/", { query: { page_size: 30, ...q }, signal });
export interface Inquiry { id: number; name: string; email?: string; phone?: string; message: string; topic?: string; status: string; created_at: string }
export const listInquiries = (signal?: AbortSignal) => api<Paged<Inquiry>>("/staff/inquiries/", { query: { page_size: 20 }, signal });

/* ---------- integrations, business, setup, demo ---------- */
export interface IntegrationField { name: string; label: string; required?: boolean }
export interface Integration {
  kind: string; provider: string; label: Bi; doc_url?: string; public_fields: IntegrationField[]; secret_fields: IntegrationField[]; supports_webhooks: boolean; supports_refund?: boolean; configured: boolean; enabled: boolean; mode: "test" | "live";
  display_name?: Bi; public_config: Record<string, string>; secrets: Record<string, { set: boolean; masked: string }>; health: string; last_success_at: string | null; last_failure_at: string | null; last_error: string; rate_limit_per_min?: number;
  checklist: { items: { key: string; done: boolean; label: Bi }[]; ready_for_live: boolean }; webhook?: { webhook_url: string; return_url: string };
}
const ik = (i: { kind: string; provider: string }) => `/staff/integrations/${i.kind}/${i.provider}/`;
export const listIntegrations = (signal?: AbortSignal) => api<Integration[] | Paged<Integration>>("/staff/integrations/", { signal }).then(list);
export const saveIntegration = (i: { kind: string; provider: string }, b: { public_config: Record<string, string>; secrets: Record<string, string> }) => api<Integration>(ik(i), { method: "PUT", ...J(b) });
export const enableIntegration = (i: { kind: string; provider: string }, b: { enabled: boolean; mode: "test" | "live" }) => api<Integration>(`${ik(i)}enable/`, { method: "POST", ...J(b) });
export const testConnection = (i: { kind: string; provider: string }) => api<{ ok?: boolean; message?: string; detail?: string }>(`${ik(i)}test-connection/`, { method: "POST", ...J({}) });
export const sandboxTest = (i: { kind: string; provider: string }, b: Record<string, unknown> = {}) => api<{ ok?: boolean; message?: string; detail?: string }>(`${ik(i)}sandbox-test/`, { method: "POST", ...J(b) });
export const rotateSecret = (i: { kind: string; provider: string }, field: string, value: string) => api(`${ik(i)}rotate-secret/`, { method: "POST", ...J({ field, value }) });
export const checklistStep = (i: { kind: string; provider: string }, step: string) => api(`${ik(i)}checklist/`, { method: "POST", ...J({ step }) });
export interface WebhookEvent { id: number; received_at?: string; created_at?: string; signature_valid: boolean; status: string; error?: string; replays?: number; event_type?: string; payload?: unknown }
export const listWebhooks = (i: { kind: string; provider: string }, signal?: AbortSignal) => api<WebhookEvent[] | Paged<WebhookEvent>>(`${ik(i)}webhooks/`, { signal }).then(list);
export const replayWebhook = (id: number) => api(`/staff/integrations/webhooks/${id}/replay/`, { method: "POST", ...J({}) });
export interface PaymentPolicy { customer_type: "company" | "individual"; methods: string[]; min_minor: number; max_minor: number | null; default_card_provider: string; surcharge_pct: string; surcharge_fixed_minor: number }
export const getPaymentPolicy = (signal?: AbortSignal) => api<PaymentPolicy[]>("/staff/payment-policy/", { signal });
export const putPaymentPolicy = (t: string, b: Partial<PaymentPolicy>) => api(`/staff/payment-policy/${t}/`, { method: "PUT", ...J(b) });

export interface BusinessFull {
  legal_name: Bi; trade_name: Bi; logo_url: string | null; cr_no: string | null; licence_no: string | null; tax_no: string | null; tax_details: string | null; address: Bi; map_url: string | null; phone: string | null; whatsapp: string | null; email: string | null;
  support: { email: string | null; phone: string | null }; opening_hours: { days_en: string; days_ar: string; from: string; to: string }[]; social_links: Record<string, string>; brand_settings: Record<string, unknown>; missing: string[]; configured: boolean;
  bank?: { bank_name: string; account_name: string; iban: string; reference_rules: Bi };
}
export const getBusiness = (signal?: AbortSignal) => api<BusinessFull>("/staff/business/", { signal });
export const saveBusiness = (b: Record<string, unknown>) => api<BusinessFull>("/staff/business/", { method: "PATCH", body: b });
export const uploadLogo = (file: File) => { const f = new FormData(); f.append("logo_file", file); return api<BusinessFull>("/staff/business/", { method: "PATCH", form: f }); };
export interface PolicyDoc { id: number; kind: string; version: number; title: Bi; body: Bi; effective_from: string; published_at: string }
export const listPolicies = (signal?: AbortSignal) => api<PolicyDoc[] | Paged<PolicyDoc>>("/staff/policies/", { signal }).then(list);
export const savePolicy = (b: { kind: string; title: Bi; body: Bi; effective_from?: string }) => api<PolicyDoc>("/staff/policies/", { method: "POST", ...J(b) });
export interface SetupItem { key: string; done: boolean; label: Bi; missing?: unknown; demo?: number }
export const getSetup = (signal?: AbortSignal) => api<{ items: SetupItem[]; ready: boolean; done: number; total: number }>("/staff/setup-checklist/", { signal });
export interface DemoInfo { demo_mode: boolean; demo_allowed: boolean; counts: Record<string, number>; records_by_model: Record<string, number> }
export const getDemo = (signal?: AbortSignal) => api<DemoInfo>("/staff/demo/", { signal });
export const loadDemo = () => api("/staff/demo/load/", { method: "POST", ...J({}) });
export const purgeDemo = (dry_run: boolean) => api<Record<string, unknown>>("/staff/demo/purge/", { method: "POST", ...J({ dry_run }) });
export const getRoles = (signal?: AbortSignal) => api<unknown>("/auth/roles/", { anonymous: true, signal });

/* ---------- on behalf of a client (API_CONTRACT 17.1, 17.2) ---------- */
export interface NewRequestBody { service?: string; bundle?: string; company?: number; individual?: number; employee_ids?: number[]; family_ids?: number[]; note?: string }
export const createRequestForClient = (b: NewRequestBody) => api<StaffRequest>("/requests/", { method: "POST", ...J(b) });
export interface NewCompanyBody { name: string; name_ar?: string; cr_no?: string; plan?: string; assigned_officer?: number; city?: string }
export const createStaffCompany = (b: NewCompanyBody) => api<CompanyRow>("/staff/companies/", { method: "POST", ...J(b) });
export interface IndividualRow { id: number; name: Bi; qid_number?: string | null; phone?: string | null; is_demo?: boolean }
export const searchIndividuals = (q: string, signal?: AbortSignal) => api<Paged<IndividualRow>>("/staff/individuals/", { query: withDemo({ page_size: 100, q: q || undefined }), signal });

/* ---------- e-signature (17.3) ---------- */
export interface SignatureRow {
  ref: string; kind: string; status: string; owner: { type: "company" | "individual"; id: number; name: string }; title: Bi; requested_at: string; expires_at: string | null;
  requested_by: { id: number | null; name: string | null; staff: boolean }; designated_signer: { id: number; name: string } | null; content_sha256: string; valid_months: number | null; can_sign?: boolean;
  signed_at: string | null; valid_until: string | null; signer: { id: number | null; name: string; role: string; id_type: string; id_number: string } | null; method: string | null; record_sha256: string | null; decided_reason: string | null; decided_at: string | null;
}
export interface SignatureVerification { valid: boolean; checks: Record<string, boolean> }
export interface SignatureDetail extends SignatureRow {
  body: Bi; evidence?: { signer_ip: string | null; signer_user_agent: string; signature_text: string | null; seal: string; verification: SignatureVerification };
}
export const listSignatures = (q: { status?: string; kind?: string; q?: string; company?: number | string; individual?: number | string; page_size?: number } = {}, signal?: AbortSignal) => api<Paged<SignatureRow>>("/staff/signatures/", { query: { page_size: 100, ...q }, signal });
export const getSignature = (ref: string, signal?: AbortSignal) => api<SignatureDetail>(`/staff/signatures/${encodeURIComponent(ref)}/`, { signal });
export interface NewSignatureBody { company?: number; individual?: number; kind: string; title_en?: string; title_ar?: string; body_en?: string; body_ar?: string; scope?: string; valid_months?: number; designated_signer?: number; expires_in_days?: number }
export const createSignature = (b: NewSignatureBody) => api<SignatureDetail>("/staff/signatures/", { method: "POST", ...J(b) });
export const cancelSignature = (ref: string, reason: string) => api<SignatureDetail>(`/staff/signatures/${ref}/cancel/`, { method: "POST", ...J({ reason }) });
export const remindSignature = (ref: string) => api<{ sent: number }>(`/staff/signatures/${ref}/remind/`, { method: "POST", ...J({}) });
export const getCertificate = (ref: string) => api<SignatureDetail>(`/staff/signatures/${ref}/certificate/`);
export const getSignatureImageUrl = (ref: string) => api<{ url: string; expires_in: number }>(`/staff/signatures/${ref}/download-url/`);
/** The printable record is HTML behind the bearer token: fetch it and hand the blob back to be opened in a tab. */
export async function fetchSignatureRecord(ref: string, lang: "en" | "ar"): Promise<Blob> {
  const token = tokenStore.get();
  const res = await fetch(buildUrl(`/staff/signatures/${encodeURIComponent(ref)}/record/`, { lang }), { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Accept-Language": lang } });
  if (!res.ok) throw new Error(String(res.status));
  return res.blob();
}

/* ---------- compliance history (17.5) and remind now (17.4) ---------- */
export interface ComplianceHistory { days: number; current: { date: string; score: number; counts?: Record<string, number> }; points: { date: string; score: number; counts?: Record<string, number> }[]; change: number | null; first_recorded: string | null; source: string; enough_history: boolean }
export const getComplianceHistory = (companyId: number | string, days: number, signal?: AbortSignal) => api<ComplianceHistory>(`/staff/companies/${companyId}/compliance-history/`, { query: { days }, signal });
export const remindDocumentNow = (documentId: number) => api<{ recipients: number; sent: number; already_sent_recently: boolean }>(`/staff/documents/${documentId}/remind/`, { method: "POST", ...J({}) });

/* ---------- staff tasks (17.8) ---------- */
export interface StaffTask { id: number; title: string; notes: string; due_date: string | null; overdue: boolean; done: boolean; done_at: string | null; assignee: { id: number; name: string }; created_by: { id: number; name: string } | null; request: string | null; company: { id: number; name: string } | null; individual: { id: number; name: string } | null; created_at: string }
export const listTasks = (q: { status?: "open" | "done" | "all"; due?: string; scope?: string; assignee?: number | string; company?: number | string; request?: string } = {}, signal?: AbortSignal) => api<Paged<StaffTask>>("/staff/tasks/", { query: { page_size: 100, ...q }, signal });
export interface NewTaskBody { title: string; notes?: string; due_date?: string; assignee?: number; request?: string; company?: number; individual?: number }
export const createTask = (b: NewTaskBody) => api<StaffTask>("/staff/tasks/", { method: "POST", ...J(b) });
export const patchTask = (id: number, b: Partial<NewTaskBody>) => api<StaffTask>(`/staff/tasks/${id}/`, { method: "PATCH", ...J(b) });
export const deleteTask = (id: number) => api(`/staff/tasks/${id}/`, { method: "DELETE" });
export const completeTask = (id: number, undo = false) => api<StaffTask>(`/staff/tasks/${id}/complete/`, { method: "POST", ...J(undo ? { undo: true } : {}) });

/* ---------- lifecycle stage counts and campaigns (17.9) ---------- */
export interface LifecycleStage { id: string; kind: "employee" | "company"; name: Bi; clients: number; companies: number; prospects: number; our_fee_per_client_minor: number; unpriced_services: number; potential_revenue_minor: number; orders: number; services: { id: string; name: Bi; our_fee_minor: number | null }[]; basis: Bi }
export const getLifecycleStats = (signal?: AbortSignal) => api<{ currency: string; include_demo: boolean; stages: LifecycleStage[]; total_potential_revenue_minor: number }>("/staff/lifecycle/", { query: withDemo(), signal });
export interface Campaign { id: number; kind: string; stage: string; title: Bi; body: Bi; service: string | null; status: "draft" | "sent"; recipients: number; sent_at: string | null; created_at: string; created_by: string | null }
export const listCampaigns = (stage?: string, signal?: AbortSignal) => api<Paged<Campaign>>("/staff/lifecycle/campaigns/", { query: { stage, page_size: 50 }, signal });
export const createCampaign = (b: { kind: string; stage: string; title_en: string; title_ar?: string; body_en: string; body_ar?: string; service?: string }) => api<Campaign>("/staff/lifecycle/campaigns/", { method: "POST", ...J(b) });
export const sendCampaign = (id: number, dry_run: boolean) => api<{ dry_run: boolean; recipients: number; companies: number }>(`/staff/lifecycle/campaigns/${id}/send/`, { method: "POST", ...J({ dry_run, ...(DEMO.include_demo ? { include_demo: true } : {}) }) });

/* ---------- partner invitation and link tracking (17.11) ---------- */
export interface PartnerInvite { referral_url?: string; invite_text?: Bi; invites_sent?: number; reminders_sent?: number; last_invited_at?: string | null; last_reminded_at?: string | null; link_copies?: number; last_link_copied_at?: string | null; text_copies?: number }
export const remindPartner = (id: number, channel: "email" | "whatsapp") => api<{ kind: "invite_sent" | "invite_reminder"; channel: string; delivery: "sent" | "logged" | "failed"; partner: Partner }>(`/staff/partners/${id}/remind/`, { method: "POST", ...J({ channel }) });
export const partnerCopied = (id: number, what: "link" | "text") => api<{ recorded: boolean; referral_url: string; invite_text: Bi }>(`/staff/partners/${id}/copied/`, { method: "POST", ...J({ what }) });
