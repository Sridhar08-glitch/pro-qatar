/**
 * Mock API for the PUBLIC WEBSITE (test and development only): service detail extras, public updates, estimate, enquiry form,
 * modules, policies and partners. Shapes equal API_CONTRACT.md sections 4, 11, 12 and 13 (checked against the live backend).
 */
import { buildCatalogue, mockServiceDocs, type MockRequest, type MockResponse } from "./backend";

const ok = (body: unknown, status = 200): MockResponse => ({ status, body });
const fail = (status: number, code: string, message: string, fields?: Record<string, string[]>): MockResponse => ({ status, body: { error: { code, message, fields: fields ?? {} } } });
const asRecord = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");

const SOURCE = { id: 1, url: "https://example.test/official-source", type: "official", title: "Official source (test fixture)", retrieved_on: "2026-01-15", language: "en" };

export function mockPublicUpdates() {
  return [
    {
      id: 1,
      title: { en: "Residence renewal needs a recent photo", ar: "تجديد الإقامة يتطلب صورة حديثة" },
      body: { en: "A recent photo is now required for residence renewals.", ar: "أصبحت الصورة الحديثة مطلوبة لتجديد الإقامة." },
      authority: { code: "MOI", name: { en: "Ministry of Interior", ar: "وزارة الداخلية" } },
      reference_no: "TEST-REF-1",
      source_url: "https://example.test/circular-1",
      type: "new_document",
      severity: "important",
      status: "published",
      published_at: new Date().toISOString(),
      effective_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      client_deadline: new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10),
      is_public: true,
      attachment_url: null,
      services: ["rp-renew"],
      changes: [
        {
          service: "rp-renew",
          name: { en: "Residence permit (QID) renewal", ar: "تجديد الإقامة (بطاقة الهوية)" },
          days: null,
          extra_step: null,
          suspended: false,
          documents: [{ document_type: "photo", name: { en: "Passport-size photo, white background", ar: "صورة شخصية بخلفية بيضاء" }, action: "add" as const, required: true, instructions: { en: "Taken in the last 6 months.", ar: "" } }],
        },
      ],
      documents_added: ["photo"],
      documents_removed: [],
    },
  ];
}

export async function handleSiteMock(req: MockRequest, path: string): Promise<MockResponse | null> {
  if (req.method === "GET") {
    const detail = /^\/catalogue\/services\/([^/]+)$/.exec(path);
    if (detail) {
      const cat = buildCatalogue();
      const id = decodeURIComponent(detail[1] ?? "");
      const s = cat.services.find((x) => x.id === id);
      if (!s) return fail(404, "not_found", "Not found.");
      const stages = cat.flows.find((f) => f.key === s.flow)?.stages ?? [];
      const docs = mockServiceDocs(id);
      return ok({
        ...s,
        description: { en: "", ar: "" },
        authority_current_name: s.authority.en,
        per_subject: false,
        stages,
        documents: docs.map((code, i) => ({ id: i + 1, document_type: code, name: cat.document_types.find((d) => d.code === code)?.name ?? { en: code, ar: code }, required: i < 2, accepted_types: ["pdf", "jpg", "png"], max_size_mb: 10, instructions: { en: "", ar: "" }, source: SOURCE })),
        government_fees:
          s.gov_fee.status === "to_confirm"
            ? [{ id: 1, kind: "gov", label: { en: "Government fee", ar: "الرسوم الحكومية" }, amount_minor: null, unit: "per application", conditions: "", notes: "", to_be_confirmed: true, source: null }]
            : [{ id: 1, kind: "gov", label: { en: "Government fee", ar: "الرسوم الحكومية" }, amount_minor: s.gov_fee.estimate_minor, unit: "per application", conditions: "", notes: "", to_be_confirmed: false, source: SOURCE }],
        third_party_fees: [],
        validity: "",
        processing: { official: "", typical_days: null, status: "to_confirm" },
        channel: "Metrash2",
        applicant: s.co && !s.pe ? "company" : "individual",
        steps: [],
        conditions: [],
        late_renewal_penalty: "",
        sources: [SOURCE],
        version_detail: { number: 1, effective_from: "2026-01-01", superseded: false, change_note: { en: "", ar: "" }, extra_steps: [] },
        price_note: { en: "", ar: "" },
      });
    }
    if (path === "/public/updates") {
      const rows = mockPublicUpdates();
      return ok({ count: rows.length, next: null, previous: null, results: rows });
    }
    if (path === "/catalogue/modules")
      return ok([
        { id: "catalogue", icon: "file", name: { en: "Service catalogue", ar: "كتالوج الخدمات" }, text: { en: "Services with fees, timings and documents.", ar: "خدمات برسومها ومددها ومستنداتها." } },
        { id: "workflow", icon: "flag", name: { en: "Request workflow", ar: "سير الطلبات" }, text: { en: "Six-stage tracking.", ar: "تتبّع من ست مراحل." } },
      ]);
    if (path === "/public/policies")
      return ok({
        privacy: { kind: "privacy", version: 1, title: { en: "Privacy policy", ar: "سياسة الخصوصية" }, body: { en: "Test privacy text.", ar: "نص خصوصية للاختبار." }, effective_from: "2026-01-01" },
        terms: { kind: "terms", configured: false },
        refund: { kind: "refund", configured: false },
      });
    const partner = /^\/public\/partners\/([^/]+)$/.exec(path);
    if (partner) return decodeURIComponent(partner[1] ?? "").toLowerCase() === "testfirm" ? ok({ code: "testfirm", name: { en: "Test Accounting Firm", ar: "مكتب الاختبار للمحاسبة" }, type: "accountant" }) : fail(404, "not_found", "Not found.");
  }
  if (req.method === "POST" && path === "/public/contact") {
    const b = asRecord(req.json);
    const fields: Record<string, string[]> = {};
    if (!str(b.name).trim()) fields.name = ["This field is required."];
    if (!str(b.message).trim()) fields.message = ["This field is required."];
    if (!str(b.email).trim() && !str(b.phone).trim()) fields.email = ["Provide an e-mail or a phone number."];
    return Object.keys(fields).length ? fail(400, "validation_error", "Some fields are not valid.", fields) : ok({ id: Date.now() % 100000, received: true }, 201);
  }
  if (req.method === "POST" && path === "/public/estimate") {
    const cat = buildCatalogue();
    const b = asRecord(req.json);
    const items = Array.isArray(b.items) ? (b.items as Record<string, unknown>[]) : [];
    const employees = Number(b.employees) || 1;
    let fee = 0;
    let gov = 0;
    let feeTbc = false;
    let govTbc = false;
    const lines = items.map((it) => {
      const ids = it.bundle ? (cat.bundles.find((x) => x.id === it.bundle)?.items ?? []) : it.service ? [String(it.service)] : [];
      const qty = Number(it.quantity) || 1;
      let f = 0;
      let g = 0;
      const inner = ids.flatMap((id) => {
        const s = cat.services.find((x) => x.id === id);
        if (!s) return [];
        if (s.our_fee.amount_minor === null) feeTbc = true;
        if (s.gov_fee.status === "to_confirm") govTbc = true;
        f += (s.our_fee.amount_minor ?? 0) * qty;
        g += (s.gov_fee.status === "to_confirm" ? 0 : (s.gov_fee.estimate_minor ?? 0)) * qty;
        return [{ service: id, quantity: qty, price_status: s.gov_fee.status, fee_status: s.our_fee.status }];
      });
      fee += f;
      gov += g;
      const name = it.bundle ? (cat.bundles.find((x) => x.id === it.bundle)?.name ?? { en: String(it.bundle), ar: String(it.bundle) }) : (cat.services.find((x) => x.id === it.service)?.name ?? { en: String(it.service), ar: String(it.service) });
      return { item: name, fee_minor: f, gov_fee_minor: g, discount_minor: 0, total_minor: f + g, lines: inner };
    });
    return ok({ lines, fee_minor: fee, gov_fee_minor: gov, discount_minor: 0, total_minor: fee + gov, currency: "QAR", indicative: true, gov_fee_to_confirm: govTbc, fee_to_confirm: feeTbc, employees });
  }
  return null;
}
