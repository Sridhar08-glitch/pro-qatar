import { clone, fail, ok, pageOf, snap, type CompanyHandler } from "./company";

/** Mock handlers of the company "people" part: employees (list/detail/create/patch/delete/import/self-service link) and the employee-owned document calls. */
/* eslint-disable @typescript-eslint/no-explicit-any */
let state: { employees: any[]; detail: Record<string, any>; seq: number } | null = null;
function db() {
  if (!state) state = { employees: clone(snap.employees), detail: clone(snap.employeeDetail), seq: 1000 };
  return state;
}
export function resetPeopleMock(): void {
  state = null;
}

const lifecycle = () => snap.employeeDetail[Object.keys(snap.employeeDetail)[0] as string]?.lifecycle;
const missing = { expiry_date: null, days_left: null, status: "missing" };

function build(id: number, body: Record<string, any>): any {
  const name = String(body.name ?? "");
  return {
    id,
    name: { en: name, ar: String(body.name_ar || name) },
    nationality: body.nationality ?? "",
    job_title: body.job_title ?? "",
    department: body.department ?? "",
    qid_number: body.qid_number ?? "",
    passport_number: body.passport_number ?? "",
    health_card_number: body.health_card_number ?? "",
    work_permit_status: body.work_permit_status ?? "valid",
    visa_status: "",
    phone: body.phone ?? "",
    email: body.email ?? "",
    status: body.status ?? "active",
    lifecycle_phase: body.lifecycle_phase ?? "renew",
    joined_on: null,
    qid: missing,
    passport: missing,
    health_card: missing,
    work_permit: missing,
    next_expiry_days: null,
  };
}

export const handle: CompanyHandler = async (req, path) => {
  const m = /^\/employees(?:\/(\d+|import))?(?:\/(self-service-link))?$/.exec(path);
  if (!m) return null;
  const d = db();
  const [, idPart, sub] = m;
  if (!idPart) {
    if (req.method === "GET") {
      const q = (req.query.get("q") ?? "").toLowerCase();
      const dept = req.query.get("department");
      const within = req.query.get("expiring_within");
      let rows = d.employees.filter((e) => (!q || `${e.name.en} ${e.name.ar} ${e.qid_number} ${e.job_title}`.toLowerCase().includes(q)) && (!dept || e.department === dept));
      if (within) rows = rows.filter((e) => e.next_expiry_days !== null && e.next_expiry_days <= Number(within));
      if (req.query.get("ordering") === "next_expiry") rows = [...rows].sort((a, b) => (a.next_expiry_days ?? 1e9) - (b.next_expiry_days ?? 1e9));
      return ok(pageOf(rows));
    }
    if (req.method === "POST") {
      const body = (req.json ?? {}) as Record<string, any>;
      if (!String(body.name ?? "").trim()) return fail(400, "validation_error", "Some fields are not valid.", { name: ["This field is required."] });
      d.seq += 1;
      const e = build(d.seq, body);
      d.employees.push(e);
      const detail = { ...e, documents: [], lifecycle: clone(lifecycle()) };
      d.detail[String(e.id)] = detail;
      return ok(detail, 201);
    }
    return null;
  }
  if (idPart === "import") {
    if (req.method !== "POST") return null;
    const body = (req.json ?? {}) as { csv?: string; dry_run?: boolean };
    const lines = String(body.csv ?? "").split(/\r?\n/).filter(Boolean);
    const header = (lines.shift() ?? "").split(",").map((h) => h.trim().toLowerCase());
    if (!header.includes("name")) return fail(400, "validation_error", "Some fields are not valid.", { file: ["The CSV needs a header row with a 'name' column."] });
    const errors: { row: number; error: string }[] = [];
    let created = 0;
    lines.forEach((ln, i) => {
      const cells = ln.split(",");
      const row = Object.fromEntries(header.map((h, k) => [h, (cells[k] ?? "").trim()]));
      if (!row.name) return void errors.push({ row: i + 2, error: "Name is required." });
      if (row.qid_number && d.employees.some((e) => e.qid_number === row.qid_number)) return void errors.push({ row: i + 2, error: "An employee with this QID already exists." });
      if (!body.dry_run) {
        d.seq += 1;
        d.employees.push(build(d.seq, { ...row, status: "new" }));
      }
      created += 1;
    });
    return ok({ rows: lines.length, created, errors, dry_run: !!body.dry_run });
  }
  const id = Number(idPart);
  const idx = d.employees.findIndex((e) => e.id === id);
  if (idx < 0) return fail(404, "not_found", "Not found.");
  if (sub) {
    if (req.method === "POST") return ok({ url: `http://localhost/me#/mock-token-${id}`, token: `mock-token-${id}`, expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString() }, 201);
    if (req.method === "DELETE") return ok({ revoked: 1 });
    return null;
  }
  if (req.method === "GET") return ok(d.detail[String(id)] ?? { ...d.employees[idx], documents: [], lifecycle: clone(lifecycle()) });
  if (req.method === "PATCH") {
    const body = (req.json ?? {}) as Record<string, any>;
    const cur = d.employees[idx];
    const next = { ...cur, ...body, name: body.name ? { en: body.name, ar: body.name_ar || body.name } : cur.name };
    delete next.name_ar;
    d.employees[idx] = next;
    d.detail[String(id)] = { ...(d.detail[String(id)] ?? { documents: [], lifecycle: clone(lifecycle()) }), ...next };
    return ok(d.detail[String(id)]);
  }
  if (req.method === "DELETE") {
    d.employees.splice(idx, 1);
    return { status: 204 };
  }
  return null;
};
