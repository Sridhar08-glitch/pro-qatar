"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, parseErrorBody } from "@/lib/api";
import { buildUrl } from "@/lib/api/client";
import { tokenStore } from "@/lib/auth/token-store";
import type { DocumentSlot, Page, ServiceRequest } from "@/lib/api/types";
import type { Localized } from "@/lib/i18n/config";
import { useCompany, type CompanyRole } from "../CompanyProvider";

const list = <T,>(d: Page<T> | T[]): T[] => (Array.isArray(d) ? d : d.results);

// ---------------------------------------------------------------- types (API_CONTRACT sections 3, 5, 7, 10, 11)
export interface TeamUser {
  id: number;
  email: string;
  phone: string | null;
  full_name: string;
  full_name_ar?: string;
  initials?: string;
  totp_enabled?: boolean;
}
export interface TeamMember {
  id: number;
  user: TeamUser;
  role: CompanyRole;
  is_active: boolean;
  employee: number | null;
  created_at: string;
}
export interface TeamInvitation {
  id: number;
  email: string;
  role: CompanyRole;
  expires_at: string;
  created_at: string;
}
export interface CompanyInfo {
  id: number;
  name: Localized;
  plan: string;
  city: string;
  registrations: Record<string, { number: string | null; expiry_date: string | null; days_left: number | null; document_id: number | null }>;
  contact: { name: Localized; role: string; phone: string; email: string };
  address: Localized;
  approval: { required: boolean; threshold_minor: number };
  is_demo?: boolean;
}
export interface CompanyPatch {
  name?: string;
  name_ar?: string;
  cr_no?: string;
  tax_no?: string;
  contact_name?: string;
  contact_phone?: string;
  contact_email?: string;
  contact_role?: string;
  address_en?: string;
  address_ar?: string;
  approval_required?: boolean;
  approval_threshold_minor?: number;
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
export interface SessionRow {
  id: string;
  user_agent: string;
  ip: string | null;
  created_at: string;
  last_seen_at: string;
  current: boolean;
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
  published_at: string | null;
  effective_date: string | null;
  client_deadline: string | null;
  attachment_url: string | null;
  services: string[];
  read: boolean;
  /** Per user: a dismissed notice is hidden from the feed (API_CONTRACT 17.10). */
  dismissed?: boolean;
  reasons?: string[];
  open_documents?: number;
  changes?: {
    service: string;
    fee_minor: number | null;
    gov_fee_estimate_minor: number | null;
    days_min: number | null;
    days_max: number | null;
    extra_step: Localized | null;
    blocks_progress: boolean;
    suspended: boolean;
    documents: { document_type: string; action: "add" | "remove"; required: boolean; instructions: Localized }[];
  }[];
}
export interface RejectionReason {
  code: string;
  name: Localized;
}
export type RolesMatrix = Record<string, string[]>;
export interface DocLite {
  id: number;
  name: string | Localized;
  document_type: string;
}

// ---------------------------------------------------------------- team
export function useMembers() {
  const { companyId } = useCompany();
  return useQuery({ queryKey: ["company", companyId, "team", "members"], queryFn: ({ signal }) => api<Page<TeamMember> | TeamMember[]>("/team/members/", { signal }).then(list) });
}
export function useInvitations(enabled = true) {
  const { companyId } = useCompany();
  return useQuery({ queryKey: ["company", companyId, "team", "invitations"], enabled, queryFn: ({ signal }) => api<Page<TeamInvitation> | TeamInvitation[]>("/team/invitations/", { signal }).then(list) });
}
export function useRoles() {
  return useQuery({ queryKey: ["auth", "roles"], staleTime: 10 * 60_000, queryFn: ({ signal }) => api<RolesMatrix>("/auth/roles/", { signal }) });
}
export function useTeamMutations() {
  const qc = useQueryClient();
  const { companyId } = useCompany();
  const done = () => qc.invalidateQueries({ queryKey: ["company", companyId, "team"] });
  return {
    invite: useMutation({ mutationFn: (b: { email: string; role: string }) => api<TeamInvitation>("/team/invitations/", { method: "POST", body: b }), onSuccess: done }),
    revoke: useMutation({ mutationFn: (id: number) => api<void>(`/team/invitations/${id}/`, { method: "DELETE" }), onSuccess: done }),
    update: useMutation({ mutationFn: ({ id, ...b }: { id: number; role?: string; is_active?: boolean }) => api<TeamMember>(`/team/members/${id}/`, { method: "PATCH", body: b }), onSuccess: done }),
    remove: useMutation({ mutationFn: (id: number) => api<void>(`/team/members/${id}/`, { method: "DELETE" }), onSuccess: done }),
  };
}

// ---------------------------------------------------------------- approvals
export function useApprovalRequests() {
  const { companyId } = useCompany();
  return useQuery({ queryKey: ["company", companyId, "approvals"], queryFn: ({ signal }) => api<Page<ServiceRequest> | ServiceRequest[]>("/requests/", { signal, query: { page_size: 200 } }).then(list) });
}
export function useDecide() {
  const qc = useQueryClient();
  const { companyId } = useCompany();
  return useMutation({
    mutationFn: ({ ref, decision, note }: { ref: string; decision: "approve" | "reject"; note?: string }) => api<ServiceRequest>(`/requests/${encodeURIComponent(ref)}/${decision}/`, { method: "POST", body: { note: note ?? "" } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["company", companyId, "approvals"] });
      void qc.invalidateQueries({ queryKey: ["company", companyId, "requests"] });
    },
  });
}

// ---------------------------------------------------------------- company / settings
export function useCompanyInfo() {
  const { companyId } = useCompany();
  return useQuery({ queryKey: ["company", companyId, "info"], queryFn: ({ signal }) => api<CompanyInfo>("/company/", { signal }) });
}
export function useSaveCompany() {
  const qc = useQueryClient();
  const { companyId } = useCompany();
  return useMutation({ mutationFn: (b: CompanyPatch) => api<CompanyInfo>("/company/", { method: "PATCH", body: b }), onSuccess: (d) => qc.setQueryData(["company", companyId, "info"], d) });
}
export function usePrefs() {
  return useQuery({ queryKey: ["notification-preferences"], queryFn: ({ signal }) => api<NotificationPrefs>("/notification-preferences/", { signal }) });
}
export function useSavePrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Partial<NotificationPrefs>) => api<NotificationPrefs>("/notification-preferences/", { method: "PUT", body: b }),
    onSuccess: (d) => qc.setQueryData(["notification-preferences"], d),
  });
}
export function useSessions() {
  return useQuery({ queryKey: ["auth", "sessions"], queryFn: ({ signal }) => api<Page<SessionRow> | SessionRow[]>("/auth/sessions/", { signal }).then(list) });
}
export const revokeSession = (id: string) => api<void>(`/auth/sessions/${encodeURIComponent(id)}/`, { method: "DELETE" });
export const changePassword = (b: { old_password: string; new_password: string }) => api<void>("/auth/password/change/", { method: "POST", body: b });
export const twoFaSetup = () => api<{ secret: string; otpauth_uri: string }>("/auth/2fa/setup/", { method: "POST", body: {} });
export const twoFaEnable = (code: string) => api<unknown>("/auth/2fa/enable/", { method: "POST", body: { code } });
export const twoFaDisable = (password: string) => api<unknown>("/auth/2fa/disable/", { method: "POST", body: { password } });
export const exportMyData = () => api<unknown>("/me/export/");
export const requestDeletion = (document_ids: number[]) => api<{ deleted: number; retention_days: number }>("/me/deletion-request/", { method: "POST", body: { document_ids } });
export function useVaultDocs(enabled: boolean) {
  const { companyId } = useCompany();
  return useQuery({ queryKey: ["company", companyId, "vault-lite"], enabled, queryFn: ({ signal }) => api<Page<DocLite> | DocLite[]>("/documents/", { signal, query: { page_size: 200 } }).then(list) });
}

// ---------------------------------------------------------------- government updates
export function useUpdates(authority?: string, dismissed = false) {
  const { companyId } = useCompany();
  return useQuery({ queryKey: ["company", companyId, "updates", authority ?? "all", dismissed ? "dismissed" : "active"], queryFn: ({ signal }) => api<Page<GovUpdate> | GovUpdate[]>("/updates/", { signal, query: { authority, dismissed: dismissed ? 1 : undefined, page_size: 200 } }).then(list) });
}
/** POST /updates/{id}/dismiss/ hides the notice for this user; DELETE brings it back (undo). */
export function useDismissUpdate() {
  const qc = useQueryClient();
  const { companyId } = useCompany();
  return useMutation({
    mutationFn: ({ id, undo }: { id: number; undo?: boolean }) => api<{ dismissed: boolean; notice_id: number }>(`/updates/${id}/dismiss/`, { method: undo ? "DELETE" : "POST" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["company", companyId, "updates"] });
      void qc.invalidateQueries({ queryKey: ["company", companyId, "update"] });
      void qc.invalidateQueries({ queryKey: ["company", "updates-feed"] });
    },
  });
}
export function useUpdate(id: number | null) {
  const { companyId } = useCompany();
  return useQuery({ queryKey: ["company", companyId, "update", id], enabled: id !== null, queryFn: ({ signal }) => api<GovUpdate>(`/updates/${id}/`, { signal }) });
}
export function useMarkUpdateRead() {
  const qc = useQueryClient();
  const { companyId } = useCompany();
  return useMutation({ mutationFn: (id: number) => api<unknown>(`/updates/${id}/read/`, { method: "POST" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["company", companyId, "updates"] }) });
}

// ---------------------------------------------------------------- requested documents
export function useSlots() {
  const { companyId } = useCompany();
  return useQuery({ queryKey: ["company", companyId, "slots"], queryFn: ({ signal }) => api<Page<DocumentSlot> | DocumentSlot[]>("/document-requests/", { signal, query: { page_size: 200 } }).then(list) });
}
export function useRejectionReasons() {
  return useQuery({ queryKey: ["rejection-reasons"], staleTime: 10 * 60_000, queryFn: ({ signal }) => api<RejectionReason[] | Page<RejectionReason>>("/rejection-reasons/", { signal }).then(list) });
}
export function useInvalidateSlots() {
  const qc = useQueryClient();
  const { companyId } = useCompany();
  return () => {
    void qc.invalidateQueries({ queryKey: ["company", companyId, "slots"] });
    void qc.invalidateQueries({ queryKey: ["company", companyId, "updates"] });
    void qc.invalidateQueries({ queryKey: ["company", companyId, "requests"] });
  };
}

/** POST /document-requests/{id}/upload/ with several files (pages) in ONE multipart request (field `files`), with real upload progress. */
export function uploadSlotFiles(slotId: number, files: File[], on: { progress?: (f: number) => void; checking?: () => void; signal?: AbortSignal; companyId?: string | null } = {}): Promise<DocumentSlot> {
  return new Promise<DocumentSlot>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", buildUrl(`/document-requests/${slotId}/upload/`));
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Accept-Language", document.documentElement.lang === "ar" ? "ar" : "en");
    const token = tokenStore.get();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    if (on.companyId) xhr.setRequestHeader("X-Company-Id", on.companyId);
    xhr.withCredentials = false;
    xhr.upload.onprogress = (e) => e.lengthComputable && on.progress?.(e.loaded / e.total);
    xhr.upload.onload = () => {
      on.progress?.(1);
      on.checking?.();
    };
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText) as unknown;
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as DocumentSlot);
      else reject(parseErrorBody(xhr.status, body));
    };
    xhr.onerror = () => reject(new ApiError(0, "network_error", "Network error"));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    on.signal?.addEventListener("abort", () => xhr.abort());
    const form = new FormData();
    for (const f of files) form.append("files", f);
    xhr.send(form);
  });
}
