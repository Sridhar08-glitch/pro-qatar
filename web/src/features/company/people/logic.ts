import type { Employee } from "./api";

export type EmpFilter = "all" | "exp" | "30" | "60" | "90";
export type EmpSort = "next" | "name" | "qid" | "health";

export const FILTERS: Record<EmpFilter, (e: Employee) => boolean> = {
  all: () => true,
  exp: (e) => e.next_expiry_days !== null && e.next_expiry_days < 0,
  "30": (e) => e.next_expiry_days !== null && e.next_expiry_days >= 0 && e.next_expiry_days <= 30,
  "60": (e) => e.next_expiry_days !== null && e.next_expiry_days >= 0 && e.next_expiry_days <= 60,
  "90": (e) => e.next_expiry_days !== null && e.next_expiry_days >= 0 && e.next_expiry_days <= 90,
};
const big = Number.MAX_SAFE_INTEGER;
export function sortEmployees(list: Employee[], by: EmpSort, locale: "en" | "ar"): Employee[] {
  const key: Record<EmpSort, (e: Employee) => number | string> = {
    next: (e) => e.next_expiry_days ?? big,
    name: (e) => (locale === "ar" ? e.name.ar || e.name.en : e.name.en),
    qid: (e) => e.qid.days_left ?? big,
    health: (e) => e.health_card.days_left ?? big,
  };
  const k = key[by];
  return [...list].sort((a, b) => (k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0));
}
export function searchEmployees(list: Employee[], q: string): Employee[] {
  const s = q.trim().toLowerCase();
  if (!s) return list;
  return list.filter((e) => `${e.name.en} ${e.name.ar} ${e.job_title} ${e.nationality} ${e.qid_number} ${e.department}`.toLowerCase().includes(s));
}
/** Index of the employee's lifecycle phase in the stages list. */
export function phaseIndex(stages: { id: string }[], phase: string): number {
  return Math.max(0, stages.findIndex((s) => s.id === phase));
}

// ---------- CSV (columns of POST /employees/import/)
export const CSV_COLUMNS = ["name", "name_ar", "nationality", "job_title", "department", "qid_number", "passport_number", "phone", "email"] as const;
export const CSV_TEMPLATE = `${CSV_COLUMNS.join(",")}\n`;
export type CsvProblem = "nameMissing" | "qidFormat" | "emailFormat" | "duplicateQid";
export interface CsvRow {
  line: number;
  values: Record<string, string>;
  problems: CsvProblem[];
}
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i] as string;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}
/** Parses CSV text; null when there is no header row with a "name" column. */
export function parseCsv(text: string, existingQids: ReadonlySet<string> = new Set()): { header: string[]; rows: CsvRow[] } | null {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return null;
  const header = splitCsvLine(lines[0] as string).map((h) => h.toLowerCase());
  if (!header.includes("name")) return null;
  const seen = new Set<string>();
  const rows = lines.slice(1).map<CsvRow>((ln, i) => {
    const cells = splitCsvLine(ln);
    const values: Record<string, string> = {};
    header.forEach((h, idx) => {
      values[h] = cells[idx] ?? "";
    });
    const problems: CsvProblem[] = [];
    if (!values.name || values.name.length < 2) problems.push("nameMissing");
    const qid = values.qid_number ?? "";
    if (qid && !/^\d{11}$/.test(qid)) problems.push("qidFormat");
    if (values.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email)) problems.push("emailFormat");
    if (qid && (existingQids.has(qid) || seen.has(qid))) problems.push("duplicateQid");
    if (qid) seen.add(qid);
    return { line: i + 2, values, problems };
  });
  return { header, rows };
}
/** CSV text (importable columns only) of the rows without problems: what is sent to the API. */
export function toImportCsv(rows: CsvRow[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const good = rows.filter((r) => r.problems.length === 0);
  return [CSV_COLUMNS.join(","), ...good.map((r) => CSV_COLUMNS.map((c) => esc(r.values[c] ?? "")).join(","))].join("\n");
}
