import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { results } from "@/lib/api/mappers";
import type { DocumentSlot, Invoice, InvoiceSummary, Page, ServiceRequest } from "@/lib/api/types";
import type { Localized } from "@/lib/i18n/config";

/** GET /company/ */
export interface CompanyInfo {
  id: number;
  name: Localized;
  plan: string;
  since: string | null;
  city: string;
  assigned_officer: { id: number; name: string } | null;
  registrations: Record<"cr" | "licence" | "establishment" | "tax" | "chamber" | "lease", { number: string | null; expiry_date: string | null; days_left: number | null; document_id: number | null }>;
  contact: { name: Localized; role: string; phone: string; email: string };
  address: Localized | null;
  compliance_score: number;
  approval: { required: boolean; threshold_minor: number };
  is_demo?: boolean;
}
/** GET /compliance/ */
export interface FixItem {
  kind: "expired" | "expiring" | "missing" | string;
  document_type: string;
  document_name: Localized;
  owner: string;
  owner_ref: string;
  days_left: number | null;
  document_id: number | null;
  severity: number;
  renewal_service: string | null;
}
export interface Compliance {
  score: number;
  checked: number;
  issues_total: number;
  fix: FixItem[];
}
/** GET /radar/ item */
export interface RadarItem {
  document_id: number;
  document_type: string;
  name: Localized;
  owner: string;
  employee_id: number | null;
  family_member_id: number | null;
  expiry_date: string;
  days_left: number;
  urgency: "expired" | "d7" | "d30" | "d60" | "d90";
  renewal_service: string | null;
  renewable: boolean;
}
export interface Radar {
  within_days: number;
  count: number;
  items: RadarItem[];
}
export interface EmployeeLite {
  id: number;
  name: Localized;
  job_title: string;
  department: string;
  status: string;
  qid: { expiry_date: string | null; days_left: number | null };
  health_card: { expiry_date: string | null; days_left: number | null };
  next_expiry_days: number | null;
}
export interface RequestMessage {
  id: number;
  side: "client" | "staff" | string;
  internal: boolean;
  body: string;
  at: string;
  author: string | null;
  attachments: { name: string; size: number; content_type: string; url: string }[];
}

export const getCompany = (signal?: AbortSignal) => api<CompanyInfo>("/company/", { signal });
export const getCompliance = (signal?: AbortSignal) => api<Compliance>("/compliance/", { signal });
export const getRadar = (within = 90, signal?: AbortSignal) => api<Radar>("/radar/", { query: { within_days: within }, signal });
export const listCompanyRequests = (query: { q?: string; status?: string; needs_action?: number; open?: number } = {}, signal?: AbortSignal) =>
  api<Page<ServiceRequest> | ServiceRequest[]>("/requests/", { query: { page_size: 200, ...query }, signal }).then(results);
export const getCompanyRequest = (ref: string, signal?: AbortSignal) => api<ServiceRequest>(`/requests/${encodeURIComponent(ref)}/`, { signal });
export const listEmployeesLite = (signal?: AbortSignal) => api<Page<EmployeeLite> | EmployeeLite[]>("/employees/", { query: { page_size: 200 }, signal }).then(results);
export const listOpenDocumentRequests = (signal?: AbortSignal) => api<Page<DocumentSlot> | DocumentSlot[]>("/document-requests/", { query: { open: 1, page_size: 200 }, signal }).then(results);
export const listUpdates = (signal?: AbortSignal) => api<Page<{ id: number; read: boolean; title: Localized; severity: string }> | { id: number; read: boolean; title: Localized; severity: string }[]>("/updates/", { query: { page_size: 100 }, signal }).then(results);
export const getInvoice = (n: string, signal?: AbortSignal) => api<Invoice>(`/invoices/${encodeURIComponent(n)}/`, { signal });
export const decideRequest = (ref: string, decision: "approve" | "reject", note: string) => api<ServiceRequest>(`/requests/${encodeURIComponent(ref)}/${decision}/`, { method: "POST", body: { note } });
export const rateRequest = (ref: string, stars: number, comment: string) => api<unknown>(`/requests/${encodeURIComponent(ref)}/rate/`, { method: "POST", body: { stars, comment } });
export const listMessages = (ref: string, signal?: AbortSignal) => api<Page<RequestMessage> | RequestMessage[]>(`/requests/${encodeURIComponent(ref)}/messages/`, { signal }).then(results);
export const sendMessage = (ref: string, body: string) => {
  const form = new FormData();
  form.append("body", body);
  return api<RequestMessage>(`/requests/${encodeURIComponent(ref)}/messages/`, { method: "POST", form });
};
export const renewDocument = (documentId: number) => api<ServiceRequest>(`/expiry/${documentId}/renew/`, { method: "POST", body: {} });

export interface EstimateLine {
  item: Localized;
  fee_minor: number;
  gov_fee_minor: number;
  discount_minor: number;
  total_minor: number;
  lines: { service: string; name: Localized; quantity: number; unit_fee_minor: number; fee_minor: number; gov_fee_minor: number; price_status: "verified" | "indicative" | "to_confirm"; fee_status: "set" | "unset" | "demo"; bundle_discount_minor: number; volume_discount_minor: number }[];
}
export interface Estimate {
  lines: EstimateLine[];
  fee_minor: number;
  gov_fee_minor: number;
  discount_minor: number;
  total_minor: number;
  gov_fee_to_confirm: boolean;
  fee_to_confirm: boolean;
  indicative: boolean;
}
export const estimate = (item: { service?: string; bundle?: string; quantity?: number }, employees: number, signal?: AbortSignal) =>
  api<Estimate>("/public/estimate/", { method: "POST", body: { items: [item], employees }, anonymous: true, signal });

export interface NewRequestInput {
  service?: string;
  bundle?: string;
  employee_ids?: number[];
  new_hire_name?: string;
  quantity?: number;
  note?: string;
}
export const createCompanyRequest = (input: NewRequestInput) => api<ServiceRequest>("/requests/", { method: "POST", body: input });

export interface ServiceDetail {
  id: string;
  per_subject?: boolean;
  documents?: { document_type: string; name: Localized; required: boolean; instructions?: Localized | string; source?: string }[];
  late_renewal_penalty?: unknown;
}
export const getServiceDetail = (id: string, signal?: AbortSignal) => api<ServiceDetail>(`/catalogue/services/${encodeURIComponent(id)}/`, { anonymous: true, signal });

export function useCompanyInfo() {
  return useQuery({ queryKey: ["company", "info"], queryFn: ({ signal }) => getCompany(signal), staleTime: 60_000 });
}
export type { InvoiceSummary };
