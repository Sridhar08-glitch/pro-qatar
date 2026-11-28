/**
 * Endpoints of the public website (no login). Contract: API_CONTRACT.md sections 4, 11, 12, 13.
 * Everything is anonymous: no bearer token is sent and no refresh is attempted.
 */
import { api } from "@/lib/api/client";
import type { Page, TrackResult } from "@/lib/api/types";
import type { Localized } from "@/lib/i18n/config";

export interface SourceRef {
  id?: number;
  url: string | null;
  type: "official" | "secondary" | string;
  title: string;
  retrieved_on: string | null;
}
export interface ServiceDocument {
  id: number;
  document_type: string;
  name: Localized;
  required: boolean;
  scope?: string;
  has_expiry?: boolean;
  accepted_types: string[];
  max_size_mb: number;
  instructions: Localized;
  source: SourceRef | null;
}
export interface FeeComponent {
  id: number;
  kind: "gov" | "third_party" | string;
  label: Localized;
  amount_minor: number | null;
  unit: string;
  conditions: string;
  notes: string;
  to_be_confirmed: boolean;
  source: SourceRef | null;
}
/** GET /catalogue/services/{id}/ adds these to the list item (contract section 4). */
export interface ServiceDetailExtra {
  description?: Localized;
  authority_current_name?: string;
  per_subject?: boolean;
  stages: { n: number; label: Localized }[];
  documents: ServiceDocument[];
  government_fees: FeeComponent[];
  third_party_fees: FeeComponent[];
  validity?: string;
  processing?: { official: string; typical_days: number | null; status: string };
  channel?: string;
  applicant?: string;
  steps?: string[];
  conditions?: string[];
  late_renewal_penalty?: string;
  sources?: SourceRef[];
  version_detail?: { number: number; effective_from: string | null; superseded?: boolean; change_note?: Localized; extra_steps?: unknown[] };
  price_note?: Localized;
}

export interface PublicUpdate {
  id: number;
  title: Localized;
  body: Localized;
  authority: { code: string; name: Localized } | null;
  reference_no: string | null;
  source_url: string | null;
  type: string;
  severity: string;
  status: string;
  published_at: string | null;
  effective_date: string | null;
  client_deadline: string | null;
  is_public: boolean;
  attachment_url: string | null;
  /** Ids of the services this update changes. */
  services: string[];
  /** Per-service "what changes" (API_CONTRACT 17.12). Absent on older payloads. */
  changes?: UpdateServiceChange[];
  documents_added?: string[];
  documents_removed?: string[];
}
export interface UpdateDocumentChange {
  document_type: string;
  name: Localized;
  action: "add" | "remove";
  required: boolean;
  instructions?: Localized | null;
}
export interface UpdateServiceChange {
  service: string;
  name: Localized;
  days: { min: number | null; max: number | null } | null;
  extra_step: Localized | null;
  suspended: boolean;
  documents: UpdateDocumentChange[];
}

export interface EstimateItem {
  service?: string;
  bundle?: string;
  quantity?: number;
}
export interface EstimateResult {
  lines: { item: Localized; fee_minor: number; gov_fee_minor: number; discount_minor: number; total_minor: number; lines?: { service: string; quantity: number; price_status?: string; fee_status?: string }[] }[];
  fee_minor: number;
  gov_fee_minor: number;
  discount_minor: number;
  total_minor: number;
  currency: "QAR";
  indicative: boolean;
  gov_fee_to_confirm: boolean;
  fee_to_confirm: boolean;
  note_en?: string;
  note_ar?: string;
  employees?: number;
}

export interface ContactInput {
  name: string;
  email?: string;
  phone?: string;
  message: string;
  company_name?: string;
  topic?: string;
  partner_code?: string;
}
export interface PolicyDoc {
  kind: string;
  configured?: boolean;
  version?: number;
  title?: Localized;
  body?: Localized;
  effective_from?: string;
}
export interface CatalogueModule {
  id: string;
  icon: string;
  name: Localized;
  text: Localized;
}

const anon = { anonymous: true } as const;

export function getServiceDetail(id: string, signal?: AbortSignal) {
  return api<import("@/lib/api/types").Service & ServiceDetailExtra>(`/catalogue/services/${encodeURIComponent(id)}/`, { ...anon, signal });
}
export function getPublicUpdates(params: { authority?: string; service?: string; q?: string } = {}, signal?: AbortSignal) {
  return api<Page<PublicUpdate> | PublicUpdate[]>("/public/updates/", { ...anon, query: params, signal });
}
export function getModules(signal?: AbortSignal) {
  return api<CatalogueModule[] | Page<CatalogueModule>>("/catalogue/modules/", { ...anon, signal });
}
export function getPolicies(signal?: AbortSignal) {
  return api<Record<string, PolicyDoc>>("/public/policies/", { ...anon, signal });
}
export function getPartner(code: string, signal?: AbortSignal) {
  return api<{ code: string; name: Localized; type: string }>(`/public/partners/${encodeURIComponent(code)}/`, { ...anon, signal });
}
export function estimate(body: { items: EstimateItem[]; employees: number }, signal?: AbortSignal) {
  return api<EstimateResult>("/public/estimate/", { ...anon, method: "POST", body, signal });
}
export function track(body: { reference: string; contact: string }) {
  return api<TrackResult>("/public/track/", { ...anon, method: "POST", body });
}
export function sendContact(body: ContactInput) {
  return api<{ id: number; received: boolean }>("/public/contact/", { ...anon, method: "POST", body });
}
