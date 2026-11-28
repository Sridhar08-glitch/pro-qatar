import { describe, expect, it } from "vitest";
import { snap } from "@/mocks/company";
import type { Employee } from "@/features/company/people/api";
import { CSV_TEMPLATE, FILTERS, parseCsv, phaseIndex, searchEmployees, sortEmployees, splitCsvLine, toImportCsv } from "@/features/company/people/logic";
import { suggestFor } from "@/features/company/people/ServicesPage";

const emps = snap.employees as Employee[];

describe("employee filters and sorting", () => {
  it("expiry buckets follow next_expiry_days", () => {
    const e = (d: number | null) => ({ next_expiry_days: d }) as Employee;
    expect(FILTERS.exp(e(-1))).toBe(true);
    expect(FILTERS.exp(e(0))).toBe(false);
    expect(FILTERS["30"](e(30))).toBe(true);
    expect(FILTERS["30"](e(31))).toBe(false);
    expect(FILTERS["30"](e(-3))).toBe(false);
    expect(FILTERS["90"](e(null))).toBe(false);
    expect(FILTERS.all(e(null))).toBe(true);
  });
  it("sorts by the soonest expiry first and keeps people without dates last", () => {
    const sorted = sortEmployees(emps, "next", "en");
    const days = sorted.map((x) => x.next_expiry_days ?? Infinity);
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });
  it("sorts by name in both languages", () => {
    expect(sortEmployees(emps, "name", "ar")[0]?.name.ar).toBeTruthy();
  });
  it("searches name, title and nationality", () => {
    const first = emps[0] as Employee;
    expect(searchEmployees(emps, first.name.en.slice(0, 4).toUpperCase()).map((x) => x.id)).toContain(first.id);
    expect(searchEmployees(emps, "zzzz-nothing")).toEqual([]);
  });
  it("finds the lifecycle phase index", () => {
    expect(phaseIndex([{ id: "a" }, { id: "b" }], "b")).toBe(1);
    expect(phaseIndex([{ id: "a" }], "zzz")).toBe(0);
  });
  it("suggests renewals from days left", () => {
    const e = { status: "active", qid: { days_left: 9 }, health_card: { days_left: 200 }, passport: { days_left: 100 } } as unknown as Employee;
    expect(suggestFor(e, ["contract-amend"])).toEqual(["rp-renew", "rp-passport", "contract-amend"]);
    expect(suggestFor({ ...e, status: "new" }, [])[0]).toBe("medical-fit");
  });
});

describe("CSV import helpers", () => {
  it("splits quoted cells", () => {
    expect(splitCsvLine('a,"b, c",d')).toEqual(["a", "b, c", "d"]);
    expect(splitCsvLine('"he said ""hi""",x')).toEqual(['he said "hi"', "x"]);
  });
  it("rejects a file without a name column", () => {
    expect(parseCsv("foo,bar\n1,2")).toBeNull();
    expect(parseCsv("")).toBeNull();
    expect(CSV_TEMPLATE.startsWith("name,")).toBe(true);
  });
  it("flags missing names, bad QIDs, bad e-mails and duplicates", () => {
    const csv = ["name,qid_number,email", "Bilal Ahmed,29601234501,b@x.qa", ",29601234502,", "Kamal,123,", "Dup One,29601234501,", "Eve,29601234503,not-mail", "Taken,29999999999,"].join("\n");
    const r = parseCsv(csv, new Set(["29999999999"]));
    expect(r?.rows.map((x) => x.problems)).toEqual([[], ["nameMissing"], ["qidFormat"], ["duplicateQid"], ["emailFormat"], ["duplicateQid"]]);
    expect(r?.rows[0]?.line).toBe(2);
  });
  it("builds the import payload from the good rows only", () => {
    const r = parseCsv('name,qid_number,job_title\nA One,29601234501,"Driver, night"\nX,12,Y');
    const out = toImportCsv(r?.rows ?? []);
    expect(out.split("\n")).toHaveLength(2);
    expect(out).toContain('"Driver, night"');
  });
});
