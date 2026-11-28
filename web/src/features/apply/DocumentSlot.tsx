"use client";
import { useCallback } from "react";
import { useLocale } from "next-intl";
import { DocumentCard } from "@/components/ui/DocumentCard";
import { UploadDropzone } from "@/components/ui/UploadDropzone";
import { useUpload } from "@/hooks/useUpload";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import type { DocumentSlot as Slot } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";

/** One required document: status card + upload dropzone wired to the upload service (useUpload). */
export function DocumentSlot({ doc, transport, onChanged }: { reference?: string; doc: Slot; transport?: UploadTransport; onChanged: (slot: Slot) => void }) {
  const locale = useLocale() as Locale;
  // The upload answers with the updated slot: merge it directly (no refetch, so concurrent uploads cannot overwrite each other).
  const onAccepted = useCallback((slot: Slot) => onChanged(slot), [onChanged]);
  const up = useUpload({ slotId: doc.id, transport, onAccepted });
  const status = up.busy ? "uploaded" : doc.status;
  const rejection = doc.rejection ? (typeof doc.rejection.text === "string" ? { en: doc.rejection.text, ar: doc.rejection.text } : doc.rejection.text) : null;
  return (
    <DocumentCard name={doc.name} status={status} required={doc.required} rejectionReason={rejection} files={doc.current_file ? [{ id: String(doc.current_file.id), name: doc.current_file.name, size: doc.current_file.size }] : []}>
      <UploadDropzone label={pick(doc.name, locale) || doc.document_type} entries={up.entries} onFiles={(f) => void up.addFiles(f)} onRetry={up.retry} onRemove={up.remove} />
    </DocumentCard>
  );
}
