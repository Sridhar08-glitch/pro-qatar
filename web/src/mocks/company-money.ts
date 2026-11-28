import { clone, fail, ok, pageOf, snap, type CompanyHandler } from "./company";

/**
 * Mock handlers of the company money part: documents vault, radar/renew, wallet and invoices, payments, request messages, reports.
 * Answers come from the snapshot of the seeded backend; writes mutate an in-memory copy.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
const state = {
  documents: clone(snap.documents) as any[],
  radar: clone(snap.radar) as any,
  invoices: clone(snap.invoices) as any[],
  invoiceDetail: clone(snap.invoiceDetail) as Record<string, any>,
  wallet: clone(snap.wallet) as any,
  tx: clone(snap.walletTransactions) as any[],
  topups: clone(snap.walletTopups) as any[],
  payments: clone(snap.payments) as any[],
  messages: clone(snap.requestMessages) as Record<string, any[]>,
  seq: 1000,
};

const csv = (rows: (string | number)[][]) => rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");

export const handle: CompanyHandler = async (req, path) => {
  const m = req.method;
  // ----- documents
  if (path === "/documents" && m === "GET") return ok(pageOf(state.documents));
  if (path === "/documents" && m === "POST") {
    const type = String(req.form?.get("document_type") ?? "");
    const file = req.form?.get("files");
    if (!type) return fail(400, "validation_error", "Some fields are not valid.", { document_type: ["This field is required."] });
    if (!(file instanceof Blob)) return fail(400, "validation_error", "Some fields are not valid.", { files: ["Choose at least one file."] });
    const expiry = String(req.form?.get("expiry_date") ?? "") || null;
    const doc = {
      id: ++state.seq,
      document_type: type,
      name: { en: type, ar: type },
      owner: null,
      employee_id: null,
      family_member_id: null,
      number: String(req.form?.get("number") ?? ""),
      expiry_date: expiry,
      expiry_confirmed: !!expiry,
      days_left: expiry ? Math.round((new Date(expiry).getTime() - Date.now()) / 86_400_000) : null,
      has_expiry: !!expiry,
      review_status: "pending",
      updated_at: new Date().toISOString(),
      current_file: { id: state.seq, version: 1, is_current: true, name: file instanceof File ? file.name : "file", content_type: "application/pdf", size: file.size, uploaded_at: new Date().toISOString(), uploaded_by: "You" },
    };
    state.documents.unshift(doc);
    return ok(doc, 201);
  }
  let r = /^\/documents\/(\d+)$/.exec(path);
  if (r) {
    const d = state.documents.find((x) => String(x.id) === r![1]);
    if (!d) return fail(404, "not_found", "Not found.");
    if (m === "GET") return ok(d);
    if (m === "PATCH") {
      Object.assign(d, (req.json as object) ?? {});
      return ok(d);
    }
    if (m === "DELETE") {
      state.documents = state.documents.filter((x) => x !== d);
      return { status: 204 };
    }
  }
  r = /^\/documents\/(\d+)\/download-url$/.exec(path);
  if (r && m === "GET") return ok({ url: `http://localhost/mock-download/${r[1]}`, expires_in: 300 });
  r = /^\/documents\/(\d+)\/extract$/.exec(path);
  if (r && m === "POST") return ok({ id: 1, engine: "stub", fields: {}, confidence: null, status: "empty" }, 201);
  r = /^\/documents\/(\d+)\/extraction\/confirm$/.exec(path);
  if (r && m === "POST") {
    const d = state.documents.find((x) => String(x.id) === r![1]);
    if (d) Object.assign(d, { ...(req.json as object), expiry_confirmed: true });
    return ok(d ?? {});
  }
  // ----- radar
  if (path === "/radar" && m === "GET") return ok(state.radar);
  r = /^\/expiry\/(\d+)\/renew$/.exec(path);
  if (r && m === "POST") {
    const it = state.radar.items.find((x: any) => String(x.document_id) === r![1]);
    if (!it?.renewable) return fail(409, "no_renewal_service", "There is no renewal service for this document.");
    return ok({ ref: `PQ-${++state.seq}` }, 201);
  }
  // ----- wallet and invoices
  if (path === "/wallet" && m === "GET") return ok(state.wallet);
  if (path === "/wallet/transactions" && m === "GET") return ok(pageOf(state.tx));
  if (path === "/wallet/topups" && m === "GET") return ok(state.topups);
  if (path === "/wallet/topups" && m === "POST") {
    const amount = Number(req.form?.get("amount_minor"));
    if (!(req.form?.get("proof") instanceof Blob)) return fail(400, "proof_required", "Upload the bank transfer proof.", { proof: ["This field is required."] });
    const t = { id: ++state.seq, amount_minor: amount, status: "pending", method: "bank_transfer", reference_note: String(req.form?.get("reference") ?? ""), created_at: new Date().toISOString(), decided_at: null, reject_reason: null, proof_url: null };
    state.topups.unshift(t);
    return ok(t, 201);
  }
  if (path === "/invoices" && m === "GET") return ok(pageOf(state.invoices));
  r = /^\/invoices\/([^/]+)$/.exec(path);
  if (r && m === "GET") {
    const v = state.invoiceDetail[decodeURIComponent(r[1]!)];
    return v ? ok(v) : fail(404, "not_found", "Not found.");
  }
  r = /^\/invoices\/([^/]+)\/html$/.exec(path);
  if (r && m === "GET") return { status: 200, body: "<html><body>Invoice</body></html>" };
  if (path === "/payments" && m === "GET") return ok(pageOf(state.payments));
  if (path === "/integrations/payment-methods" && m === "GET") return ok(snap.paymentMethods);
  // ----- request messages
  r = /^\/requests\/([^/]+)\/messages$/.exec(path);
  if (r) {
    const ref = decodeURIComponent(r[1]!);
    if (m === "GET") return ok(state.messages[ref] ?? []);
    if (m === "POST") {
      const msg = { id: ++state.seq, side: "client", internal: false, body: String(req.form?.get("body") ?? (req.json as any)?.body ?? ""), at: new Date().toISOString(), author: "You", attachments: [] };
      (state.messages[ref] = state.messages[ref] ?? []).push(msg);
      return ok(msg, 201);
    }
  }
  // ----- reports
  r = /^\/reports\/(compliance|cost-per-employee|requests-per-month)$/.exec(path);
  if (r && m === "GET") {
    const key = r[1] === "compliance" ? "compliance" : r[1] === "cost-per-employee" ? "cost" : "perMonth";
    if (req.query.get("format") === "csv") return { status: 200, body: csv([["report", String(r[1])]]) };
    const body = snap.reports[key];
    return ok(key === "compliance" ? { ...body, month: req.query.get("month") ?? body.month } : body);
  }
  return null;
};
