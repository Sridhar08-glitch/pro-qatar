"use client";
import { useCallback, useEffect, useReducer, useRef } from "react";
import type { UploadState } from "@/config/constants";
import { xhrUpload, type UploadTransport } from "@/lib/api/endpoints/documents";
import { isApiError } from "@/lib/api/errors";
import type { DocumentSlot } from "@/lib/api/types";
import { safeFileName, validateFile, type RejectCode } from "@/lib/upload/validate";

export interface UploadReason {
  /** Client-side validation code, or a server code. */
  code: RejectCode | "server" | "network" | "unknown";
  /** Server message (already translated by the API through Accept-Language). */
  message?: string;
}
export interface UploadEntry {
  id: string;
  name: string;
  size: number;
  state: UploadState;
  /** 0..1 */
  progress: number;
  reason?: UploadReason;
  /** The updated slot returned by the API once accepted. */
  result?: DocumentSlot;
}

type Action =
  | { type: "add"; entry: UploadEntry }
  | { type: "patch"; id: string; patch: Partial<UploadEntry> }
  | { type: "remove"; id: string }
  | { type: "reset" };

export function uploadReducer(state: UploadEntry[], a: Action): UploadEntry[] {
  switch (a.type) {
    case "add":
      return [...state, a.entry];
    case "patch":
      return state.map((e) => (e.id === a.id ? { ...e, ...a.patch } : e));
    case "remove":
      return state.filter((e) => e.id !== a.id);
    case "reset":
      return [];
  }
}

/** API error codes that mean "this file is not acceptable" (not retryable): the slot stays open. */
const FILE_REJECTIONS = new Set(["file_type_not_allowed", "file_too_large", "file_corrupt", "file_unsafe", "file_infected", "validation_error"]);

export interface UseUploadOptions {
  /** Id of the requested-document slot. */
  slotId: number;
  transport?: UploadTransport;
  onAccepted?: (slot: DocumentSlot) => void;
  /** Allow several files for the slot (multi-page documents). Default true. */
  multiple?: boolean;
}

let seq = 0;
/**
 * Upload service hook for one document slot (POST /document-requests/{id}/upload/, field `files`).
 * Per file: queued -> uploading (progress) -> checking (server validation) -> accepted | rejected | failed. Retry re-sends the same File.
 * Transport is injectable (tests, direct-to-storage later).
 */
export function useUpload({ slotId, transport = xhrUpload, onAccepted, multiple = true }: UseUploadOptions) {
  const [entries, dispatch] = useReducer(uploadReducer, [] as UploadEntry[]);
  const files = useRef(new Map<string, File>());
  const aborts = useRef(new Map<string, AbortController>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const current = aborts.current;
    return () => {
      mounted.current = false;
      current.forEach((c) => c.abort());
    };
  }, []);

  const send = useCallback(
    async (id: string, file: File) => {
      const ctl = new AbortController();
      aborts.current.set(id, ctl);
      const patch = (p: Partial<UploadEntry>) => mounted.current && dispatch({ type: "patch", id, patch: p });
      patch({ state: "uploading", progress: 0, reason: undefined });
      try {
        const slot = await transport({
          slotId,
          file,
          signal: ctl.signal,
          onProgress: (f) => patch({ progress: f }),
          onChecking: () => patch({ state: "checking", progress: 1 }),
        });
        patch({ state: "accepted", progress: 1, result: slot });
        onAccepted?.(slot);
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        if (isApiError(e) && (FILE_REJECTIONS.has(e.code) || e.status === 413 || e.status === 415)) patch({ state: "rejected", reason: { code: "server", message: e.message } });
        else if (isApiError(e) && e.isNetwork) patch({ state: "failed", reason: { code: "network" } });
        else patch({ state: "failed", reason: { code: "unknown", message: isApiError(e) ? e.message : undefined } });
      } finally {
        aborts.current.delete(id);
      }
    },
    [slotId, onAccepted, transport],
  );

  const addFiles = useCallback(
    async (list: FileList | File[]) => {
      let incoming = Array.from(list);
      if (!multiple) incoming = incoming.slice(0, 1);
      for (const file of incoming) {
        const id = `u${++seq}`;
        const base: UploadEntry = { id, name: safeFileName(file.name), size: file.size, state: "queued", progress: 0 };
        if (!multiple) dispatch({ type: "reset" });
        dispatch({ type: "add", entry: base });
        const v = await validateFile(file);
        if (!v.ok) {
          dispatch({ type: "patch", id, patch: { state: "rejected", reason: { code: v.code } } });
          continue;
        }
        files.current.set(id, file);
        void send(id, file);
      }
    },
    [multiple, send],
  );

  const retry = useCallback(
    (id: string) => {
      const f = files.current.get(id);
      if (f) void send(id, f);
    },
    [send],
  );
  const remove = useCallback((id: string) => {
    aborts.current.get(id)?.abort();
    files.current.delete(id);
    dispatch({ type: "remove", id });
  }, []);

  const busy = entries.some((e) => e.state === "queued" || e.state === "uploading" || e.state === "checking");
  const accepted = entries.filter((e) => e.state === "accepted");
  return { entries, addFiles, retry, remove, busy, accepted };
}
