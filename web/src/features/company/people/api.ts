"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { results } from "@/lib/api/mappers";
import type { Page, ServiceRequest } from "@/lib/api/types";
import type { Localized } from "@/lib/i18n/config";
import { useCompany } from "../CompanyProvider";

/** One document slot summary on the employee row (qid, passport, health_card, work_permit). */
export interface DocStatus {
  expiry_date: string | null;
  days_left: number | null;
  status: "valid" | "expiring" | "expired" | "missing" | "unconfirmed";
  document_id?: number;
}
export interface Employee {
  id: number;
  name: Localized;
  nationality: string;
  job_title: string;
  department: string;
  qid_number: string;
  passport_number: string;
  health_card_number: string;
  work_permit_status: "valid" | "expired" | "pending" | "none";
  visa_status: string;
  phone: string;
  email: string;
  status: "active" | "action" | "new" | "exited";
  lifecycle_phase: string;
  joined_on: string | null;
  qid: DocStatus;
  passport: DocStatus;
  health_card: DocStatus;
  work_permit: DocStatus;
  next_expiry_days: number | null;
}
export interface EmployeeDocument {
  id: number;
  document_type: string;
  name: Localized;
  number: string;
  expiry_date: string | null;
  expiry_confirmed: boolean;
  review_status: string;
}
export interface EmployeeDetail extends Employee {
  documents: EmployeeDocument[];
  lifecycle: { phase: string; stages: { id: string; name: Localized; current: boolean }[]; next_services: string[] };
}
export interface EmployeeInput {
  name: string;
  name_ar?: string;
  nationality?: string;
  job_title?: string;
  department?: string;
  qid_number?: string;
  passport_number?: string;
  health_card_number?: string;
  phone?: string;
  email?: string;
  work_permit_status?: string;
  status?: string;
  lifecycle_phase?: string;
}
export interface ImportReport {
  rows: number;
  created: number;
  errors: { row: number; error: string }[];
  dry_run: boolean;
}
export interface SelfServiceLink {
  url: string;
  token: string;
  expires_at: string;
}
export interface ExtractionResult {
  id: number;
  engine: string;
  fields: Record<string, string>;
  confidence: number | null;
  status: string;
}

export const empKey = (company: string | null) => ["company", company, "employees"] as const;

export interface EmployeeQuery {
  q?: string;
  status?: string;
  department?: string;
  expiring_within?: number;
  ordering?: string;
}

export const employeesApi = {
  list: (params: EmployeeQuery = {}, signal?: AbortSignal) => api<Page<Employee> | Employee[]>("/employees/", { query: { page_size: 200, ...params }, signal }).then(results),
  get: (id: number | string, signal?: AbortSignal) => api<EmployeeDetail>(`/employees/${id}/`, { signal }),
  create: (input: EmployeeInput) => api<EmployeeDetail>("/employees/", { method: "POST", body: input }),
  patch: (id: number, input: Partial<EmployeeInput>) => api<EmployeeDetail>(`/employees/${id}/`, { method: "PATCH", body: input }),
  remove: (id: number) => api<void>(`/employees/${id}/`, { method: "DELETE" }),
  importCsv: (csv: string, dryRun: boolean) => api<ImportReport>("/employees/import/", { method: "POST", body: { csv, dry_run: dryRun } }),
  issueLink: (id: number) => api<SelfServiceLink>(`/employees/${id}/self-service-link/`, { method: "POST" }),
  revokeLink: (id: number) => api<{ revoked: number }>(`/employees/${id}/self-service-link/`, { method: "DELETE" }),
  renewDocument: (documentId: number) => api<ServiceRequest>(`/expiry/${documentId}/renew/`, { method: "POST", body: {} }),
  uploadDocument: (input: { employeeId: number; documentType: string; file: File; expiry?: string; number?: string }) => {
    const form = new FormData();
    form.append("document_type", input.documentType);
    form.append("employee_id", String(input.employeeId));
    form.append("files", input.file);
    if (input.expiry) form.append("expiry_date", input.expiry);
    if (input.number) form.append("number", input.number);
    return api<EmployeeDocument>("/documents/", { method: "POST", form });
  },
  setDocument: (documentId: number, body: { expiry_date?: string | null; number?: string }) => api<EmployeeDocument>(`/documents/${documentId}/`, { method: "PATCH", body }),
  extract: (documentId: number) => api<ExtractionResult>(`/documents/${documentId}/extract/`, { method: "POST", body: {} }),
  confirmExtraction: (documentId: number, body: { expiry_date?: string; number?: string; result_id?: number }) =>
    api<EmployeeDocument>(`/documents/${documentId}/extraction/confirm/`, { method: "POST", body }),
};

export function useEmployees(params: EmployeeQuery = {}) {
  const { companyId } = useCompany();
  return useQuery({ queryKey: [...empKey(companyId), "list", params], queryFn: ({ signal }) => employeesApi.list(params, signal), enabled: !!companyId });
}
export function useEmployee(id: number | string | null) {
  const { companyId } = useCompany();
  return useQuery({ queryKey: [...empKey(companyId), "detail", id], queryFn: ({ signal }) => employeesApi.get(id as number, signal), enabled: !!companyId && id !== null });
}
/** Invalidates every employee query of the acting company (and the radar/compliance numbers that depend on them). */
export function useInvalidateEmployees() {
  const qc = useQueryClient();
  const { companyId } = useCompany();
  return () => {
    void qc.invalidateQueries({ queryKey: empKey(companyId) });
    void qc.invalidateQueries({ queryKey: ["company", companyId, "radar"] });
    void qc.invalidateQueries({ queryKey: ["company", companyId, "compliance"] });
  };
}
export function useEmployeeMutation<TIn, TOut>(fn: (v: TIn) => Promise<TOut>) {
  const inv = useInvalidateEmployees();
  return useMutation({ mutationFn: fn, onSuccess: inv });
}

export interface BulkOutcome {
  employee: Employee;
  kind: "qid" | "health";
  ok: boolean;
  ref?: string;
  error?: string;
}
/** Bulk renewals: one renewal request per employee document through POST /expiry/{document_id}/renew/ (the pre-filled renewal). */
export async function renewMany(list: Employee[], kinds: ("qid" | "health")[], describe: (e: unknown) => string): Promise<BulkOutcome[]> {
  const out: BulkOutcome[] = [];
  for (const employee of list) {
    for (const kind of kinds) {
      const doc = kind === "qid" ? employee.qid : employee.health_card;
      if (!doc.document_id) {
        out.push({ employee, kind, ok: false, error: "missing" });
        continue;
      }
      try {
        const r = await employeesApi.renewDocument(doc.document_id);
        out.push({ employee, kind, ok: true, ref: r.ref });
      } catch (e) {
        out.push({ employee, kind, ok: false, error: describe(e) });
      }
    }
  }
  return out;
}
