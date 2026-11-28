import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useUpload } from "@/hooks/useUpload";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import { ApiError } from "@/lib/api/errors";
import type { DocumentSlot } from "@/lib/api/types";
import { makeFile } from "./utils";

const slot = (name: string): DocumentSlot => ({
  id: 1, request: "PQ-1", update_id: null, document_type: "passport", name: { en: "Passport", ar: "جواز" }, required: true, source: "service", status: "uploaded", due_date: null, overdue: false, note: "",
  instructions: { en: "", ar: "" }, subject: { employee_id: null, family_member_id: null, name: null }, accepted_types: ["pdf"], max_size_mb: 10, has_expiry: false, template_url: null,
  current_file: { id: 5, version: 1, is_current: true, name, content_type: "application/pdf", size: 4096, uploaded_at: "2026-11-26T10:00:00Z" }, rejection: null, waived_reason: null,
});

describe("useUpload", () => {
  it("moves a file through uploading, checking and accepted, with progress", async () => {
    const transport: UploadTransport = async ({ file, onProgress, onChecking }) => {
      onProgress?.(0.5);
      onChecking?.();
      await new Promise((r) => setTimeout(r, 5));
      return slot(file.name);
    };
    const { result } = renderHook(() => useUpload({ slotId: 1, transport }));
    await act(async () => {
      await result.current.addFiles([makeFile("a.pdf")]);
    });
    await waitFor(() => expect(result.current.entries[0]?.state).toBe("accepted"));
    expect(result.current.accepted).toHaveLength(1);
    expect(result.current.entries[0]!.progress).toBe(1);
    expect(result.current.entries[0]!.result?.status).toBe("uploaded");
  });
  it("handles several files and removes them", async () => {
    const transport: UploadTransport = async ({ file }) => slot(file.name);
    const { result } = renderHook(() => useUpload({ slotId: 1, transport }));
    await act(async () => {
      await result.current.addFiles([makeFile("a.pdf"), makeFile("b.png", "png")]);
    });
    await waitFor(() => expect(result.current.accepted).toHaveLength(2));
    act(() => result.current.remove(result.current.entries[0]!.id));
    expect(result.current.entries).toHaveLength(1);
  });
  it("rejects invalid files before sending anything", async () => {
    let sent = 0;
    const transport: UploadTransport = async ({ file }) => {
      sent++;
      return slot(file.name);
    };
    const { result } = renderHook(() => useUpload({ slotId: 1, transport }));
    await act(async () => {
      await result.current.addFiles([makeFile("bad.pdf", "text")]);
    });
    expect(result.current.entries[0]).toMatchObject({ state: "rejected", reason: { code: "content" } });
    expect(sent).toBe(0);
  });
  it("turns API file errors into a rejection with the server message, and network errors into a retryable failure", async () => {
    let n = 0;
    const transport: UploadTransport = async () => {
      n++;
      if (n === 1) throw new ApiError(0, "network_error", "Network error");
      throw new ApiError(415, "file_type_not_allowed", "Only PDF, JPG and PNG files are accepted.");
    };
    const { result } = renderHook(() => useUpload({ slotId: 1, transport }));
    await act(async () => {
      await result.current.addFiles([makeFile("a.pdf")]);
    });
    await waitFor(() => expect(result.current.entries[0]?.state).toBe("failed"));
    act(() => result.current.retry(result.current.entries[0]!.id));
    await waitFor(() => expect(result.current.entries[0]?.state).toBe("rejected"));
    expect(result.current.entries[0]?.reason).toMatchObject({ code: "server", message: "Only PDF, JPG and PNG files are accepted." });
  });
  it("keeps one file when multiple is false", async () => {
    const transport: UploadTransport = async ({ file }) => slot(file.name);
    const { result } = renderHook(() => useUpload({ slotId: 1, transport, multiple: false }));
    await act(async () => {
      await result.current.addFiles([makeFile("a.pdf"), makeFile("b.pdf")]);
    });
    await waitFor(() => expect(result.current.entries).toHaveLength(1));
  });
});
