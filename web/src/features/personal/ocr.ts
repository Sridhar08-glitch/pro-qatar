/**
 * Optional OCR for ID cards. Reading a card is a convenience: the manual path is always available and always works.
 * An adapter turns a photo of a card into suggested field values; when it returns nothing the form simply stays as it is.
 * The default adapter uses the backend document-extraction hook (POST /documents/{id}/extract/): it stores the photo as a temporary
 * vault document, asks the backend to read it, and removes the temporary document again. With the stub engine the backend returns no
 * fields, and the UI then says it could not read the card.
 */
import * as p from "./api";

export interface OcrResult {
  name?: string;
  qid?: string;
  expiry?: string;
  number?: string;
}
export interface OcrAdapter {
  id: string;
  read(file: File): Promise<OcrResult | null>;
}

export const backendOcr: OcrAdapter = {
  id: "backend",
  async read(file) {
    const doc = await p.uploadVaultDocument({ document_type: "qid", file });
    try {
      const r = await p.extractDocument(doc.id);
      const f = r.fields ?? {};
      const out: OcrResult = { name: f.name ?? f.full_name, qid: f.qid ?? f.qid_number ?? f.id_number, expiry: f.expiry_date ?? f.expiry, number: f.number };
      return out.name || out.qid || out.expiry || out.number ? out : null;
    } finally {
      await p.deleteDocument(doc.id).catch(() => undefined);
    }
  },
};

/** Test seam: replace the adapter that screens use. */
let current: OcrAdapter = backendOcr;
export const getOcr = (): OcrAdapter => current;
export const setOcr = (a: OcrAdapter): void => {
  current = a;
};
