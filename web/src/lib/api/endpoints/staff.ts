import { api } from "../client";
import { results } from "../mappers";
import type { Page, ServiceRequest, SetupChecklist } from "../types";

export function listStaffRequests(params: { status?: string; q?: string; stage?: number; page_size?: number } = {}, signal?: AbortSignal): Promise<ServiceRequest[]> {
  return api<Page<ServiceRequest> | ServiceRequest[]>("/staff/requests/", { query: params, signal }).then(results);
}
export function getStaffRequest(ref: string, signal?: AbortSignal): Promise<ServiceRequest> {
  return api<ServiceRequest>(`/staff/requests/${encodeURIComponent(ref)}/`, { signal });
}
/** Signed, short-lived (5 minutes) URL for an uploaded file. */
export function getStaffFileUrl(fileId: number): Promise<{ url: string; expires_in: number }> {
  return api(`/staff/document-files/${fileId}/url/`);
}
export function getSetupChecklist(signal?: AbortSignal): Promise<SetupChecklist> {
  return api<SetupChecklist>("/staff/setup-checklist/", { signal });
}
