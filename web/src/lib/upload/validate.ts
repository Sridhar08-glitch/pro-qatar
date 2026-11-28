import { UPLOAD_RULES } from "@/config/constants";

export type DetectedType = "application/pdf" | "image/jpeg" | "image/png";
export type RejectCode = "empty" | "tooSmall" | "tooLarge" | "type" | "content" | "unreadable";

/** Real content type from magic bytes, never from the extension or the browser-provided MIME. */
export function sniffBytes(b: Uint8Array): DetectedType | null {
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return "application/pdf";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  return null;
}

async function readHead(file: Blob, n = 16): Promise<Uint8Array> {
  const slice = file.slice(0, n);
  if (typeof slice.arrayBuffer === "function") return new Uint8Array(await slice.arrayBuffer());
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(new Uint8Array(fr.result as ArrayBuffer));
    fr.onerror = () => reject(fr.error);
    fr.readAsArrayBuffer(slice);
  });
}

function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
}
const EXT_TYPE: Record<string, DetectedType> = { ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };

export type Validation = { ok: true; type: DetectedType } | { ok: false; code: RejectCode };

/** Client-side pre-check (type by extension, size, magic bytes vs extension). The server repeats and is authoritative. */
export async function validateFile(file: File, rules: { maxBytes: number } = UPLOAD_RULES): Promise<Validation> {
  if (file.size === 0) return { ok: false, code: "empty" };
  if (file.size > rules.maxBytes) return { ok: false, code: "tooLarge" };
  const byExt = EXT_TYPE[extensionOf(file.name)];
  if (!byExt) return { ok: false, code: "type" };
  if (file.size < UPLOAD_RULES.minBytes) return { ok: false, code: "tooSmall" };
  let head: Uint8Array;
  try {
    head = await readHead(file);
  } catch {
    return { ok: false, code: "unreadable" };
  }
  const real = sniffBytes(head);
  if (!real) return { ok: false, code: "content" };
  if (real !== byExt) return { ok: false, code: "content" };
  return { ok: true, type: real };
}

/** Safe display name: strips path parts and control characters. */
export function safeFileName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? "file").replace(/[\u0000-\u001f<>:"|?*]/g, "_").trim();
  return base.slice(0, 120) || "file";
}
