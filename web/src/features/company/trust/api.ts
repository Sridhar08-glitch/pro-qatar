"use client";
/** Endpoints and types of e-signature, reminders and the compliance score history (API_CONTRACT sections 17.3, 17.4, 17.5). */
import { api } from "@/lib/api/client";
import { results } from "@/lib/api/mappers";
import type { Page } from "@/lib/api/types";
import type { Localized } from "@/lib/i18n/config";

// ---------- e-signature
export type SignatureStatus = "pending" | "signed" | "declined" | "cancelled" | "expired";
export type SignatureKind = "poa" | "authorisation" | "engagement" | "other";
export interface Verification {
  valid: boolean;
  checks: Record<string, boolean>;
}
export interface Signature {
  ref: string;
  kind: SignatureKind;
  status: SignatureStatus;
  owner: { type: "company" | "individual"; id: number; name: string };
  title: Localized;
  requested_at: string;
  expires_at: string | null;
  requested_by: { id: number | null; name: string | null; staff: boolean };
  designated_signer: { id: number; name: string } | null;
  content_sha256: string;
  valid_months: number;
  can_sign?: boolean;
  signed_at: string | null;
  valid_until: string | null;
  signer: { id: number; name: string; role: string; id_type: string; id_number: string } | null;
  method: "drawn" | "typed" | null;
  record_sha256: string | null;
  decided_reason: string | null;
  decided_at: string | null;
  body?: Localized;
  evidence?: { signer_ip: string | null; signer_user_agent: string | null; signature_text: string | null; seal: string; verification: Verification };
}
export interface SignInput {
  method: "drawn" | "typed";
  signature?: string;
  typed_name?: string;
  signer_name: string;
  id_type: "qid" | "passport";
  id_number: string;
  accept: true;
  document_hash: string;
}
export const listSignatures = (status = "", signal?: AbortSignal) =>
  api<Page<Signature> | Signature[]>("/signatures/", { query: { status: status || undefined, page_size: 100 }, signal }).then(results);
export const getSignature = (ref: string, signal?: AbortSignal) => api<Signature>(`/signatures/${encodeURIComponent(ref)}/`, { signal });
export const requestSignature = (kind: "poa" | "authorisation") => api<Signature>("/signatures/", { method: "POST", body: { kind } });
export const signSignature = (ref: string, body: SignInput) => api<Signature>(`/signatures/${encodeURIComponent(ref)}/sign/`, { method: "POST", body });
export const declineSignature = (ref: string, reason: string) => api<Signature>(`/signatures/${encodeURIComponent(ref)}/decline/`, { method: "POST", body: { reason } });
export const getCertificate = (ref: string) => api<Record<string, unknown>>(`/signatures/${encodeURIComponent(ref)}/certificate/`);
export const signatureImageUrl = (ref: string) => api<{ url: string; expires_in: number }>(`/signatures/${encodeURIComponent(ref)}/download-url/`);

// ---------- reminders
export type ReminderTargetType = "document" | "employee" | "family_member";
export interface ReminderSetting {
  target: { type: ReminderTargetType; id: number };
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
export interface ReminderBody {
  enabled?: boolean;
  lead_days?: number[];
}
export interface RemindersList {
  count: number;
  results: { target: { type: ReminderTargetType; id: number }; enabled: boolean; lead_days: number[]; updated_at: string | null }[];
  account_lead_days: number[];
  available_lead_days: number[];
}
export interface RemindNowResult {
  recipients: number;
  sent: number;
  already_sent_recently: boolean;
}
const base = (type: "document" | "employee", id: number) => (type === "document" ? `/documents/${id}/reminder/` : `/employees/${id}/reminder/`);
export const getReminder = (type: "document" | "employee", id: number, signal?: AbortSignal) => api<ReminderSetting>(base(type, id), { signal });
export const putReminder = (type: "document" | "employee", id: number, body: ReminderBody) => api<ReminderSetting>(base(type, id), { method: "PUT", body });
export const resetReminder = (type: "document" | "employee", id: number) => api<void>(base(type, id), { method: "DELETE" });
export const listReminders = (signal?: AbortSignal) => api<RemindersList>("/reminders/", { signal });
export const remindNow = (documentId: number) => api<RemindNowResult>(`/documents/${documentId}/remind/`, { method: "POST", body: {} });

// ---------- compliance score history
export interface ScorePoint {
  date: string;
  score: number;
  counts: Record<string, number>;
}
export interface ScoreHistory {
  days: number;
  current: ScorePoint;
  points: ScorePoint[];
  change: number | null;
  first_recorded: string | null;
  source: string;
  enough_history: boolean;
}
export const getScoreHistory = (days = 90, signal?: AbortSignal) => api<ScoreHistory>("/compliance/history/", { query: { days }, signal });
