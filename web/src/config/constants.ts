/** Shared constants: stages, statuses, tones, upload rules, thresholds. Keep wording in messages/*.json (keys noted here). */

export type Tone = "neutral" | "ok" | "warn" | "bad" | "info" | "gold";

/** Six stages for every request. Service-specific labels come from the flow (`flows[service.flow]`). */
export const STAGE_COUNT = 6;
export type StageNo = 1 | 2 | 3 | 4 | 5 | 6;

/** Request status values (API). Message key: status.request.<value>. */
export const REQUEST_STATUSES = ["needs-docs", "in-progress", "waiting", "ready", "done", "on-hold"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_TONE: Record<RequestStatus, Tone> = {
  "needs-docs": "warn",
  "in-progress": "info",
  waiting: "info",
  ready: "ok",
  done: "ok",
  "on-hold": "bad",
};

/** Per-document lifecycle. Message key: status.document.<value>. */
export const DOCUMENT_STATUSES = ["requested", "uploaded", "under_review", "approved", "rejected", "waived", "expired"] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];
export const DOCUMENT_STATUS_TONE: Record<DocumentStatus, Tone> = {
  requested: "neutral",
  uploaded: "info",
  under_review: "info",
  approved: "ok",
  rejected: "bad",
  waived: "neutral",
  expired: "bad",
};

/** Per-file upload state shown by the dropzone. Message key: upload.state.<value>. */
export const UPLOAD_STATES = ["queued", "uploading", "checking", "accepted", "rejected", "failed"] as const;
export type UploadState = (typeof UPLOAD_STATES)[number];

export const INVOICE_STATUSES = ["draft", "unpaid", "paid", "void", "refunded"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_STATUS_TONE: Record<InvoiceStatus, Tone> = { draft: "neutral", unpaid: "warn", paid: "ok", void: "neutral", refunded: "info" };

/** Expiry urgency: days left. The Expiry Radar alerts at 90/60/30/7. */
export const RADAR_THRESHOLDS = [90, 60, 30, 7] as const;
export type Urgency = "expired" | "critical" | "soon" | "upcoming" | "ok";
export function urgencyOf(days: number): Urgency {
  if (days < 0) return "expired";
  if (days <= 7) return "critical";
  if (days <= 30) return "soon";
  if (days <= 90) return "upcoming";
  return "ok";
}
export const URGENCY_TONE: Record<Urgency, Tone> = { expired: "bad", critical: "bad", soon: "warn", upcoming: "gold", ok: "ok" };

/** Approval: a company can require approval above this amount before a request starts (QAR, minor units). */
export const DEFAULT_APPROVAL_THRESHOLD_MINOR = 200_000;

/** Upload rules (mirror of the backend defaults; the server is authoritative). */
export const UPLOAD_RULES = {
  maxBytes: 10 * 1024 * 1024,
  mimeTypes: ["application/pdf", "image/jpeg", "image/png"] as readonly string[],
  extensions: [".pdf", ".jpg", ".jpeg", ".png"] as readonly string[],
  accept: "application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png",
  minBytes: 1024,
} as const;

export const PAYMENT_METHODS = ["wallet", "bank_transfer", "fawran", "card"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];


/** Query-string / storage keys. */
export const STORAGE_KEYS = { favourites: "pq.favourites", recent: "pq.recent-services", theme: "pq.theme" } as const;

export const DISCLAIMER_KEY = "brand.disclaimer";
