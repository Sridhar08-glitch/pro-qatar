import { clone, fail, ok, pageOf, snap, type CompanyHandler } from "./company";

/** Mock handlers of the company "core" part: compliance, requests (list, detail, create, approval, rating, messages), estimate, renewals. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const requests: Any[] = clone(snap.requests);
const detail: Record<string, Any> = clone(snap.requestDetail);
const messages: Record<string, Any[]> = clone(snap.requestMessages);
let seq = 24900;

export const handle: CompanyHandler = async (req, path) => {
  const m = req.method;
  if (m === "GET" && path === "/compliance") return ok(snap.compliance);
  if (m === "GET" && path === "/requests") {
    const q = (req.query.get("q") ?? "").toLowerCase();
    return ok(pageOf(requests.filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q))));
  }
  if (m === "POST" && path === "/requests") {
    const b = (req.json ?? {}) as Any;
    const key = b.service ?? b.bundle;
    const sample = requests.find((r) => (r.service?.id ?? r.bundle?.id) === key) ?? requests[0];
    seq += 1;
    const ref = `PQ-${seq}`;
    const total = sample?.fees?.total_minor ?? 17000;
    const needsApproval = total > 200000 && b.created_by_hr;
    const r = { ...clone(sample), ref, status: needsApproval ? "on-hold" : "needs-docs", stage: 1, approval: { status: needsApproval ? "pending" : "none" }, opened_at: new Date().toISOString(), documents: [], invoices: [{ number: `INV-MOCK-${seq}`, status: "unpaid", total_minor: total, issued_on: new Date().toISOString().slice(0, 10) }], history: [], note: b.note ?? "" };
    requests.unshift(clone({ ...r, documents: undefined, invoices: undefined, history: undefined }));
    detail[ref] = r;
    return ok(r, 201);
  }
  let mm = /^\/requests\/([^/]+)$/.exec(path);
  if (m === "GET" && mm) return detail[decodeURIComponent(mm[1] as string)] ? ok(detail[decodeURIComponent(mm[1] as string)]) : fail(404, "not_found", "Not found.");
  mm = /^\/requests\/([^/]+)\/(approve|reject)$/.exec(path);
  if (m === "POST" && mm) {
    const d = detail[mm[1] as string];
    if (!d) return fail(404, "not_found", "Not found.");
    d.approval = { status: mm[2] === "approve" ? "approved" : "rejected" };
    if (mm[2] === "approve") d.status = "in-progress";
    return ok(d);
  }
  mm = /^\/requests\/([^/]+)\/rate$/.exec(path);
  if (m === "POST" && mm) {
    const d = detail[mm[1] as string];
    if (d) d.rating = Number((req.json as Any)?.stars ?? 5);
    return ok(d ?? {});
  }
  mm = /^\/requests\/([^/]+)\/messages$/.exec(path);
  if (mm) {
    const ref = mm[1] as string;
    if (m === "GET") return ok(messages[ref] ?? []);
    if (m === "POST") {
      const body = String(req.form?.get("body") ?? (req.json as Any)?.body ?? "");
      const msg = { id: Date.now(), side: "client", internal: false, body, at: new Date().toISOString(), author: "You", attachments: [] };
      (messages[ref] ??= []).push(msg);
      return ok(msg, 201);
    }
  }
  mm = /^\/expiry\/(\d+)\/renew$/.exec(path);
  if (m === "POST" && mm) {
    const item = snap.radar.items.find((i: Any) => String(i.document_id) === mm[1]);
    if (!item?.renewal_service) return fail(409, "no_renewal_service", "There is no renewal service for this document.");
    seq += 1;
    return ok({ ...clone(requests[0]), ref: `PQ-${seq}` }, 201);
  }
  if (m === "POST" && (path === "/public/estimate" || path === "/catalogue/estimate")) {
    const b = (req.json ?? {}) as Any;
    const it = (b.items ?? [])[0] ?? {};
    const qty = Math.max(1, Number(it.quantity ?? b.employees ?? 1));
    const unit = 25000;
    const fee = unit * qty;
    const disc = qty >= 3 ? Math.round(fee * 0.1) : 0;
    return ok({ lines: [{ item: { en: "Service", ar: "خدمة" }, fee_minor: fee, gov_fee_minor: 0, discount_minor: disc, total_minor: fee - disc, lines: [{ service: it.service ?? "svc", name: { en: "Service", ar: "خدمة" }, quantity: qty, unit_fee_minor: unit, fee_minor: fee, gov_fee_minor: 0, price_status: "to_confirm", fee_status: "demo", bundle_discount_minor: 0, volume_discount_minor: disc }] }], fee_minor: fee, gov_fee_minor: 0, discount_minor: disc, total_minor: fee - disc, currency: "QAR", indicative: true, gov_fee_to_confirm: true, fee_to_confirm: false });
  }
  return null;
};
