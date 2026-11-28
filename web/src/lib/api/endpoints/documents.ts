import { actingCompanyHeader, api, buildUrl } from "../client";
import { ApiError, parseErrorBody } from "../errors";
import { tokenStore } from "@/lib/auth/token-store";
import type { DocumentSlot, Page } from "../types";
import { results } from "../mappers";

export function listDocumentRequests(params: { request?: string; open?: number; status?: string } = {}, signal?: AbortSignal): Promise<DocumentSlot[]> {
  return api<Page<DocumentSlot> | DocumentSlot[]>("/document-requests/", { query: params, signal }).then(results);
}

export interface UploadArgs {
  /** Id of the requested-document slot (document-requests/{id}). */
  slotId: number;
  file: File;
  onProgress?: (fraction: number) => void;
  /** Called when all bytes were sent and the server is validating content (type, size, scan). */
  onChecking?: () => void;
  signal?: AbortSignal;
}
/** Pluggable transport so tests (and a future direct-to-storage upload) can replace XHR. Resolves with the updated slot. */
export type UploadTransport = (args: UploadArgs) => Promise<DocumentSlot>;

/** Default transport: POST /document-requests/{id}/upload/ (multipart, field `files`) with real upload progress. */
export const xhrUpload: UploadTransport = ({ slotId, file, onProgress, onChecking, signal }) =>
  new Promise<DocumentSlot>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", buildUrl(`/document-requests/${slotId}/upload/`));
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Accept-Language", document.documentElement.lang === "ar" ? "ar" : "en");
    const token = tokenStore.get();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    const acting = actingCompanyHeader();
    if (acting) xhr.setRequestHeader("X-Company-Id", acting);
    // bearer token only: no cookies are sent to the API origin
    xhr.withCredentials = false;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.upload.onload = () => {
      onProgress?.(1);
      onChecking?.();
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
    signal?.addEventListener("abort", () => xhr.abort());
    const form = new FormData();
    form.append("files", file);
    xhr.send(form);
  });
