/**
 * Endpoints of the individual app that the shared client does not wrap yet. Shapes follow API_CONTRACT.md and were checked against the
 * running backend. Everything here is plain data in, plain data out: components use these through TanStack Query.
 */
import { api } from "@/lib/api";
import { results } from "@/lib/api/mappers";
import type { DocumentSlot, FamilyMember, Invoice, Page, SlotFile } from "@/lib/api/types";
import type { Localized } from "@/lib/i18n/config";

export interface IndividualProfile {
  id: number;
  name: Localized;
  qid_number: string;
  nationality: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  delivery_address: string;
  is_demo?: boolean;
}
export interface VaultDocument {
  id: number;
  document_type: string;
  name: Localized;
  owner: string;
  employee_id: number | null;
  family_member_id: number | null;
  number: string;
  expiry_date: string | null;
  expiry_confirmed: boolean;
  days_left: number | null;
  has_expiry: boolean;
  review_status: string;
  current_file: (SlotFile & { has_thumbnail?: boolean }) | null;
}
export type Urgency = "expired" | "d7" | "d30" | "d60" | "d90";
export interface RadarItem {
  document_id: number;
  document_type: string;
  name: Localized;
  owner: string;
  family_member_id: number | null;
  expiry_date: string;
  days_left: number;
  urgency: Urgency;
  renewal_service: string | null;
  renewable: boolean;
}
export interface UpdateChange {
  service: string;
  fee_minor: number | null;
  gov_fee_estimate_minor: number | null;
  days_min: number | null;
  days_max: number | null;
  extra_step?: Localized | null;
  blocks_progress?: boolean;
  suspended?: boolean;
  documents?: { document_type: string; action: "add" | "remove"; required?: boolean; instructions?: Localized }[];
}
export interface GovUpdate {
  id: number;
  title: Localized;
  body: Localized;
  authority: { code: string; name: Localized };
  reference_no: string | null;
  source_url: string | null;
  type: string;
  severity: string;
  status: string;
  published_at: string;
  effective_date: string | null;
  client_deadline: string | null;
  services: string[];
  read: boolean;
  reasons: string[];
  open_documents: number;
  dismissed?: boolean;
  changes?: UpdateChange[];
}
export interface WalletTx {
  id: number;
  kind: "credit" | "debit";
  amount_minor: number;
  balance_after_minor: number;
  reason: string;
  invoice: string | null;
  at: string;
}
export interface Topup {
  id: number;
  amount_minor: number;
  status: string;
  reference?: string;
  created_at?: string;
}
export interface PaymentRow {
  id: number;
  invoice: string;
  method: string;
  provider: string;
  status: string;
  amount_minor: number;
  surcharge_minor: number;
  created_at: string;
  confirmed_at: string | null;
  reference_note: string | null;
  failure_reason: string | null;
}
export interface InvoiceRow {
  number: string;
  status: string;
  issued_on: string;
  due_date: string;
  paid_at: string | null;
  request: string | null;
  fee_minor: number;
  gov_fee_minor: number;
  discount_minor: number;
  total_minor: number;
}
export interface NotificationPrefs {
  in_app: boolean;
  email: boolean;
  whatsapp: boolean;
  sms: boolean;
  lead_days: number[];
  digest: boolean;
  available_lead_days: number[];
}
export interface ThreadMessage {
  id: number;
  side: "client" | "staff";
  body: string;
  at: string;
  author: string | null;
  attachments: { name: string; size: number; content_type: string; url: string }[];
}
export interface DeliveryInfo {
  method: "courier" | "pickup";
  status: "pending" | "packed" | "out" | "delivered";
  address: string;
  courier_name: string;
  courier_phone: string;
  scheduled_for: string | null;
  steps: { key: string; en: string; ar: string; at: string | null }[];
  delivery_code: string | null;
}

export const getIndividual = (signal?: AbortSignal) => api<IndividualProfile>("/individual/", { signal });
export const patchIndividual = (body: Partial<Pick<IndividualProfile, "qid_number" | "nationality" | "city" | "address" | "delivery_address">> & { name?: string; name_ar?: string }) =>
  api<IndividualProfile>("/individual/", { method: "PATCH", body });
export const patchMe = (body: { full_name?: string; email?: string; phone?: string; language?: "en" | "ar" }) => api<unknown>("/auth/me/", { method: "PATCH", body });

export const listFamily = (signal?: AbortSignal) => api<FamilyMember[] | Page<FamilyMember>>("/individual/family/", { signal }).then(results);
export interface FamilyInput {
  name: string;
  name_ar?: string;
  relation: string;
  nationality?: string;
  qid_number?: string;
  passport_number?: string;
  date_of_birth?: string | null;
}
export const createFamily = (body: FamilyInput) => api<FamilyMember>("/individual/family/", { method: "POST", body });
export const updateFamily = (id: number, body: Partial<FamilyInput>) => api<FamilyMember>(`/individual/family/${id}/`, { method: "PATCH", body });
export const deleteFamily = (id: number) => api<void>(`/individual/family/${id}/`, { method: "DELETE" });

export const listVault = (signal?: AbortSignal) => api<Page<VaultDocument> | VaultDocument[]>("/documents/", { query: { page_size: 200 }, signal }).then(results);
export const getRadar = (withinDays = 400, signal?: AbortSignal) => api<{ items: RadarItem[] }>("/radar/", { query: { within_days: withinDays }, signal }).then((r) => r.items);
export const renewDocument = (documentId: number) => api<{ ref?: string; request?: { ref: string }; reference?: string }>(`/expiry/${documentId}/renew/`, { method: "POST", body: {} });
export function uploadVaultDocument(input: { document_type: string; file: File; family_member_id?: number | null; number?: string; expiry_date?: string }) {
  const form = new FormData();
  form.append("document_type", input.document_type);
  form.append("files", input.file);
  if (input.family_member_id) form.append("family_member_id", String(input.family_member_id));
  if (input.number) form.append("number", input.number);
  if (input.expiry_date) form.append("expiry_date", input.expiry_date);
  return api<VaultDocument>("/documents/", { method: "POST", form });
}
export const documentDownloadUrl = (id: number) => api<{ url: string; expires_in: number }>(`/documents/${id}/download-url/`);
export const extractDocument = (id: number) => api<{ fields?: Record<string, string> }>(`/documents/${id}/extract/`, { method: "POST", body: {} });
export const deleteDocument = (id: number) => api<void>(`/documents/${id}/`, { method: "DELETE" });

export const listSlots = (params: { status?: string; open?: number } = {}, signal?: AbortSignal) => api<Page<DocumentSlot> | DocumentSlot[]>("/document-requests/", { query: { ...params, page_size: 200 }, signal }).then(results);
export const listUpdates = (signal?: AbortSignal) => api<Page<GovUpdate> | GovUpdate[]>("/updates/", { signal }).then(results);
export const listDismissedUpdates = (signal?: AbortSignal) => api<Page<GovUpdate> | GovUpdate[]>("/updates/", { query: { dismissed: 1 }, signal }).then(results);
export const dismissUpdate = (id: number) => api<{ dismissed: boolean; notice_id: number }>(`/updates/${id}/dismiss/`, { method: "POST", body: {} });
export const restoreUpdate = (id: number) => api<{ dismissed: boolean; notice_id: number }>(`/updates/${id}/dismiss/`, { method: "DELETE" });
export const getUpdate = (id: number, signal?: AbortSignal) => api<GovUpdate>(`/updates/${id}/`, { signal });
export const markUpdateRead = (id: number) => api<unknown>(`/updates/${id}/read/`, { method: "POST", body: {} });

export const listInvoices = (signal?: AbortSignal) => api<Page<InvoiceRow> | InvoiceRow[]>("/invoices/", { query: { page_size: 200 }, signal }).then(results);
export const getInvoiceFull = (no: string, signal?: AbortSignal) => api<Invoice>(`/invoices/${encodeURIComponent(no)}/`, { signal });
export const invoiceHtmlUrl = (no: string, lang: string) => `/invoices/${encodeURIComponent(no)}/html/?lang=${lang}`;
export const listPayments = (signal?: AbortSignal) => api<Page<PaymentRow> | PaymentRow[]>("/payments/", { query: { page_size: 200 }, signal }).then(results);
export const listWalletTx = (signal?: AbortSignal) => api<Page<WalletTx> | WalletTx[]>("/wallet/transactions/", { query: { page_size: 50 }, signal }).then(results);
export const listTopups = (signal?: AbortSignal) => api<Page<Topup> | Topup[]>("/wallet/topups/", { signal }).then(results);
export function createTopup(input: { amount_minor: number; idempotency_key: string; reference: string; proof?: File }) {
  const form = new FormData();
  form.append("amount_minor", String(input.amount_minor));
  form.append("idempotency_key", input.idempotency_key);
  form.append("reference", input.reference);
  if (input.proof) form.append("proof", input.proof);
  return api<Topup>("/wallet/topups/", { method: "POST", form });
}

export const getPrefs = (signal?: AbortSignal) => api<NotificationPrefs>("/notification-preferences/", { signal });
export const putPrefs = (body: Partial<Omit<NotificationPrefs, "available_lead_days">>) => api<NotificationPrefs>("/notification-preferences/", { method: "PATCH", body });

export const listThread = (ref: string, signal?: AbortSignal) => api<ThreadMessage[] | Page<ThreadMessage>>(`/requests/${encodeURIComponent(ref)}/messages/`, { signal }).then(results);
export function sendMessage(ref: string, body: string, file?: File) {
  const form = new FormData();
  form.append("body", body);
  if (file) form.append("files", file);
  return api<ThreadMessage>(`/requests/${encodeURIComponent(ref)}/messages/`, { method: "POST", form });
}
export const rateRequest = (ref: string, stars: number, comment = "") => api<unknown>(`/requests/${encodeURIComponent(ref)}/rate/`, { method: "POST", body: { stars, comment } });

export const exportMyData = () => api<unknown>("/me/export/");
export const requestDeletion = (document_ids: number[]) => api<{ deleted: number; retention_days: number }>("/me/deletion-request/", { method: "POST", body: { document_ids } });

export const listSessions = () => api<{ id: string | number; current?: boolean; device?: string; created_at?: string; last_seen?: string }[]>("/auth/sessions/");
export const revokeSession = (id: string | number) => api<void>(`/auth/sessions/${id}/`, { method: "DELETE" });
export const totpSetup = () => api<{ secret: string; otpauth_uri: string }>("/auth/2fa/setup/", { method: "POST", body: {} });
export const totpEnable = (code: string) => api<unknown>("/auth/2fa/enable/", { method: "POST", body: { code } });
export const totpDisable = (password: string) => api<unknown>("/auth/2fa/disable/", { method: "POST", body: { password } });
export const changePassword = (body: { current_password: string; new_password: string }) => api<unknown>("/auth/password/change/", { method: "POST", body });

/* ---- E-signature (contract 17.3), reminders (17.4), compliance history (17.5) ---- */
export type SignatureKind = "poa" | "authorisation" | "engagement" | "other";
export type SignatureStatus = "pending" | "signed" | "declined" | "cancelled" | "expired";
export interface SignatureVerification {
  valid: boolean;
  checks: { content?: boolean; record?: boolean; seal?: boolean; signature_image?: boolean };
}
export interface Signature {
  ref: string;
  kind: SignatureKind;
  status: SignatureStatus;
  owner: { type: string; id: number; name: string };
  title: Localized;
  requested_at: string;
  expires_at: string | null;
  requested_by: { id: number; name: string; staff: boolean } | null;
  designated_signer: unknown;
  content_sha256: string;
  valid_months: number;
  can_sign: boolean;
  signed_at: string | null;
  valid_until: string | null;
  signer: { id: number; name: string; role: string; id_type: string; id_number: string } | null;
  method: "drawn" | "typed" | null;
  record_sha256: string | null;
  decided_reason: string | null;
  decided_at: string | null;
  body?: Localized;
  evidence?: { signature_text?: string; verification?: SignatureVerification };
}
export interface SignInput {
  method: "drawn" | "typed";
  signature?: string;
  typed_name?: string;
  signer_name: string;
  id_type: "qid" | "passport";
  id_number: string;
  accept: boolean;
  document_hash?: string;
}
export const listSignatures = (signal?: AbortSignal) => api<Page<Signature> | Signature[]>("/signatures/", { query: { page_size: 50 }, signal }).then(results);
export const getSignature = (ref: string, signal?: AbortSignal) => api<Signature>(`/signatures/${encodeURIComponent(ref)}/`, { signal });
export const requestSignature = (kind: "poa" | "authorisation") => api<Signature>("/signatures/", { method: "POST", body: { kind } });
export const signSignature = (ref: string, body: SignInput) => api<Signature>(`/signatures/${encodeURIComponent(ref)}/sign/`, { method: "POST", body });
export const declineSignature = (ref: string, reason: string) => api<Signature>(`/signatures/${encodeURIComponent(ref)}/decline/`, { method: "POST", body: { reason } });
export const getCertificate = (ref: string, signal?: AbortSignal) => api<Signature & { verification?: SignatureVerification }>(`/signatures/${encodeURIComponent(ref)}/certificate/`, { signal });
export const signatureRecordPath = (ref: string, lang: string) => `/signatures/${encodeURIComponent(ref)}/record/?lang=${lang}`;
export const signatureImageUrl = (ref: string) => api<{ url: string; expires_in: number }>(`/signatures/${encodeURIComponent(ref)}/download-url/`);

export interface ReminderSetting {
  target: { type: "document" | "employee" | "family_member"; id: number };
  enabled: boolean;
  lead_days: number[];
  own: boolean;
  own_lead_days: number[];
  source: "document" | "family_member" | "employee" | "account";
  account_lead_days: number[];
  available_lead_days: number[];
  updated_at: string | null;
  document_id?: number;
  next_reminder?: { days_before: number; date: string } | null;
}
export interface ReminderRow {
  target: { type: "document" | "employee" | "family_member"; id: number };
  enabled: boolean;
  lead_days: number[];
  updated_at: string | null;
}
export interface ReminderList {
  count: number;
  results: ReminderRow[];
  account_lead_days: number[];
  available_lead_days: number[];
}
export type ReminderBody = { enabled?: boolean; lead_days?: number[] };
export const listReminders = (signal?: AbortSignal) => api<ReminderList>("/reminders/", { signal });
export const getDocReminder = (id: number, signal?: AbortSignal) => api<ReminderSetting>(`/documents/${id}/reminder/`, { signal });
export const putDocReminder = (id: number, body: ReminderBody) => api<ReminderSetting>(`/documents/${id}/reminder/`, { method: "PUT", body });
export const resetDocReminder = (id: number) => api<void>(`/documents/${id}/reminder/`, { method: "DELETE" });
export const getFamilyReminder = (id: number, signal?: AbortSignal) => api<ReminderSetting>(`/individual/family/${id}/reminder/`, { signal });
export const putFamilyReminder = (id: number, body: ReminderBody) => api<ReminderSetting>(`/individual/family/${id}/reminder/`, { method: "PUT", body });
export const resetFamilyReminder = (id: number) => api<void>(`/individual/family/${id}/reminder/`, { method: "DELETE" });
export const remindNow = (documentId: number) => api<{ recipients: number; sent: number; already_sent_recently: boolean }>(`/documents/${documentId}/remind/`, { method: "POST", body: {} });

export interface ComplianceHistory {
  days: number;
  current: { date: string; score: number; counts: Record<string, number> };
  points: { date: string; score: number; counts: Record<string, number> }[];
  change: number | null;
  first_recorded: string | null;
  source: string;
  enough_history: boolean;
}
export const getComplianceHistory = (days = 90, signal?: AbortSignal) => api<ComplianceHistory>("/compliance/history/", { query: { days }, signal });
