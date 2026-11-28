"use client";
/** Endpoints and types of the company money/documents screens (documents vault, radar/renewals, billing, messages, reports). */
import { api, buildUrl } from "@/lib/api/client";
import { ApiError, parseErrorBody } from "@/lib/api/errors";
import { results } from "@/lib/api/mappers";
import type { Invoice, Page, PaymentMethodsInfo, Wallet } from "@/lib/api/types";
import { tokenStore } from "@/lib/auth/token-store";
import type { Localized } from "@/lib/i18n/config";

// ---------- documents
export interface VaultFile {
  id: number;
  version: number;
  is_current: boolean;
  name: string;
  content_type: string;
  size: number;
  uploaded_at: string;
  uploaded_by: string | null;
  review_status?: string;
  has_thumbnail?: boolean;
}
export interface VaultDocument {
  id: number;
  document_type: string;
  name: Localized;
  owner: string | null;
  employee_id: number | null;
  family_member_id: number | null;
  number: string;
  expiry_date: string | null;
  expiry_confirmed: boolean;
  days_left: number | null;
  has_expiry: boolean;
  review_status: string;
  updated_at: string;
  current_file: VaultFile | null;
  files?: VaultFile[];
}
export interface DocumentTypeInfo {
  code: string;
  name: Localized;
  scope?: string;
  has_expiry?: boolean;
}
export interface DocFilters {
  kind?: "company" | "";
  document_type?: string;
  employee?: string;
  expiring_within?: number;
}
export const listDocuments = (f: DocFilters = {}, signal?: AbortSignal) =>
  api<Page<VaultDocument> | VaultDocument[]>("/documents/", { query: { ...f, page_size: 200 }, signal }).then(results);
export const listDocumentTypes = (signal?: AbortSignal) =>
  api<Page<DocumentTypeInfo> | DocumentTypeInfo[]>("/catalogue/document-types/", { anonymous: true, query: { page_size: 200 }, signal }).then(results);
export function uploadDocument(input: { document_type: string; file: File; employee_id?: string; number?: string; expiry_date?: string }): Promise<VaultDocument> {
  const form = new FormData();
  form.append("document_type", input.document_type);
  form.append("files", input.file);
  if (input.employee_id) form.append("employee_id", input.employee_id);
  if (input.number) form.append("number", input.number);
  if (input.expiry_date) form.append("expiry_date", input.expiry_date);
  return api<VaultDocument>("/documents/", { method: "POST", form });
}
export const updateDocument = (id: number, body: { number?: string; expiry_date?: string | null }) => api<VaultDocument>(`/documents/${id}/`, { method: "PATCH", body });
export const deleteDocument = (id: number) => api<void>(`/documents/${id}/`, { method: "DELETE" });
export const documentUrl = (id: number) => api<{ url: string; expires_in: number }>(`/documents/${id}/download-url/`);
export interface Extraction {
  id: number;
  engine: string;
  fields: Record<string, string | undefined>;
  confidence: number | null;
  status: string;
}
export const extractDocument = (id: number) => api<Extraction>(`/documents/${id}/extract/`, { method: "POST", body: {} });
export const confirmExtraction = (id: number, body: { expiry_date?: string; number?: string; result_id?: number }) =>
  api<VaultDocument>(`/documents/${id}/extraction/confirm/`, { method: "POST", body });
export const listEmployeesLite = (signal?: AbortSignal) =>
  api<Page<{ id: number; name: Localized }> | { id: number; name: Localized }[]>("/employees/", { query: { page_size: 200 }, signal }).then(results);

// ---------- radar / renewals
export interface RadarItem {
  document_id: number;
  document_type: string;
  name: Localized;
  owner: string | null;
  employee_id: number | null;
  family_member_id: number | null;
  expiry_date: string;
  days_left: number;
  urgency: "expired" | "d7" | "d30" | "d60" | "d90";
  renewal_service: string | null;
  renewable: boolean;
}
export const getRadar = (within = 365, signal?: AbortSignal) => api<{ within_days: number; count: number; items: RadarItem[] }>("/radar/", { query: { within_days: within }, signal });
export const renewExpiry = (documentId: number) => api<{ ref: string }>(`/expiry/${documentId}/renew/`, { method: "POST", body: {} });

// ---------- billing
export interface InvoiceRow {
  number: string;
  status: string;
  currency: "QAR";
  issued_on: string;
  due_date: string;
  paid_at: string | null;
  request: string | null;
  fee_minor: number;
  gov_fee_minor: number;
  discount_minor: number;
  total_minor: number;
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
  status: "pending" | "confirmed" | "rejected" | string;
  method: string;
  reference_note: string | null;
  created_at: string;
  decided_at: string | null;
  reject_reason: string | null;
  proof_url: string | null;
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
  reference_note: string;
  proof_url: string | null;
  failure_reason: string | null;
}
export const listInvoices = (signal?: AbortSignal) => api<Page<InvoiceRow> | InvoiceRow[]>("/invoices/", { query: { page_size: 200 }, signal }).then(results);
export const getInvoiceDetail = (n: string, signal?: AbortSignal) => api<Invoice>(`/invoices/${encodeURIComponent(n)}/`, { signal });
export const getWallet = (signal?: AbortSignal) => api<Wallet>("/wallet/", { signal });
export const listWalletTx = (signal?: AbortSignal) => api<Page<WalletTx> | WalletTx[]>("/wallet/transactions/", { signal }).then(results);
export const listTopups = (signal?: AbortSignal) => api<Page<Topup> | Topup[]>("/wallet/topups/", { signal }).then(results);
export const listPayments = (signal?: AbortSignal) => api<Page<PaymentRow> | PaymentRow[]>("/payments/", { signal }).then(results);
export const getMethods = (amount?: number, signal?: AbortSignal) => api<PaymentMethodsInfo>("/integrations/payment-methods/", { query: { amount_minor: amount }, signal });
export function requestTopup(input: { amount_minor: number; idempotency_key: string; reference: string; proof: File }): Promise<Topup> {
  const form = new FormData();
  form.append("amount_minor", String(input.amount_minor));
  form.append("idempotency_key", input.idempotency_key);
  form.append("reference", input.reference);
  form.append("proof", input.proof);
  return api<Topup>("/wallet/topups/", { method: "POST", form });
}

// ---------- messages
export interface Msg {
  id: number;
  side: "client" | "staff" | string;
  internal: boolean;
  body: string;
  at: string;
  author: string | null;
  attachments: { name: string; size: number; content_type: string; url: string }[];
}
export const listMessages = (ref: string, signal?: AbortSignal) => api<Msg[] | Page<Msg>>(`/requests/${encodeURIComponent(ref)}/messages/`, { signal }).then(results);
export function postMessage(ref: string, body: string, files: File[]): Promise<Msg> {
  const form = new FormData();
  form.append("body", body);
  for (const f of files) form.append("files", f);
  return api<Msg>(`/requests/${encodeURIComponent(ref)}/messages/`, { method: "POST", form });
}

// ---------- reports
export interface ComplianceReport {
  month: string;
  company: string;
  score: number;
  fix: { kind: string; document_name: Localized; owner: string; days_left: number; document_id: number }[];
  counts: { missing: number; expired: number; expiring: number; expiring_soon: number; unconfirmed: number };
  requests_opened: number;
  requests_completed: number;
  spent_minor: number;
  calendar_90_days: RadarItem[];
}
export interface CostReport {
  employees: { employee_id: number; name: string; requests: number; total_minor: number }[];
  total_minor: number;
  average_minor: number;
}
export interface MonthsReport {
  months: { month: string; requests: number; total_minor: number }[];
}
export const getComplianceReport = (month: string, signal?: AbortSignal) => api<ComplianceReport>("/reports/compliance/", { query: { month }, signal });
export const getCostReport = (signal?: AbortSignal) => api<CostReport>("/reports/cost-per-employee/", { signal });
export const getMonthsReport = (signal?: AbortSignal) => api<MonthsReport>("/reports/requests-per-month/", { signal });

// ---------- authenticated file helpers (CSV, printable invoice)
export async function fetchBlob(path: string, query: Record<string, string> = {}, companyId?: string | null): Promise<Blob> {
  const headers: Record<string, string> = { "Accept-Language": document.documentElement.lang === "ar" ? "ar" : "en" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers["X-Company-Id"] = companyId;
  const res = await fetch(buildUrl(path, query), { headers });
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    throw parseErrorBody(res.status, body) ?? new ApiError(res.status, "error", "Download failed");
  }
  return res.blob();
}
export function saveBlob(name: string, blob: Blob): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}
export function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
