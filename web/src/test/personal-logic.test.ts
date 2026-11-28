import { describe, expect, it } from "vitest";
import type { DocumentSlot, ServiceRequest } from "@/lib/api/types";
import type { RadarItem } from "@/features/personal/api";
import { renewalInProgress } from "@/features/personal/DocParts";
import { todoSlots, isActive } from "@/features/personal/hooks";
import { getOcr, setOcr, backendOcr } from "@/features/personal/ocr";
import { docKind, urgOf } from "@/features/personal/ui";

const slot = (id: number, status: DocumentSlot["status"], due: string | null): DocumentSlot =>
  ({ id, request: null, update_id: null, document_type: "x", name: { en: "x", ar: "x" }, required: true, source: "staff", status, due_date: due, overdue: false, note: "", instructions: { en: "", ar: "" }, subject: { employee_id: null, family_member_id: null, name: null }, accepted_types: [], max_size_mb: 10, has_expiry: false, template_url: null, current_file: null, rejection: null, waived_reason: null }) as DocumentSlot;

describe("individual app logic", () => {
  it("colours an expiry by days left like the demo (7, 30, 90)", () => {
    expect(urgOf(-3).k).toBe("bad");
    expect(urgOf(7).k).toBe("bad");
    expect(urgOf(8).k).toBe("warn");
    expect(urgOf(30).k).toBe("warn");
    expect(urgOf(31).k).toBe("info");
    expect(urgOf(90).k).toBe("info");
    expect(urgOf(91).k).toBe("ok");
  });

  it("lists only requested and rejected slots, earliest due date first, undated last", () => {
    const list = todoSlots([slot(1, "approved", "2026-01-01"), slot(2, "requested", null), slot(3, "rejected", "2026-03-01"), slot(4, "requested", "2026-02-01"), slot(5, "under_review", "2026-01-05")]);
    expect(list.map((s) => s.id)).toEqual([4, 3, 2]);
    expect(todoSlots(undefined)).toEqual([]);
  });

  it("knows when a renewal is already in progress for the same person and service", () => {
    const item = { document_id: 1, document_type: "qid", name: { en: "QID", ar: "QID" }, owner: "Lina Demo", family_member_id: 2, expiry_date: "2027-01-01", days_left: 20, urgency: "d30", renewal_service: "rp-renew", renewable: true } as RadarItem;
    const open = { ref: "PQ-1", stage: 2, status: "in-progress", service: { id: "rp-renew" }, subjects: [{ name: "Lina Demo" }] } as unknown as ServiceRequest;
    const closed = { ...open, stage: 6, status: "done" } as ServiceRequest;
    const other = { ...open, subjects: [{ name: "Someone Else" }] } as unknown as ServiceRequest;
    expect(renewalInProgress(item, [open], "Aisha")).toBe(true);
    expect(renewalInProgress(item, [closed], "Aisha")).toBe(false);
    expect(renewalInProgress(item, [other], "Aisha")).toBe(false);
    expect(renewalInProgress({ ...item, renewal_service: null }, [open], "Aisha")).toBe(false);
    expect(isActive(open)).toBe(true);
    expect(isActive(closed)).toBe(false);
  });

  it("maps document types to the demo's ID card kinds", () => {
    expect(docKind("qid").cls).toBe("k-qid");
    expect(docKind("health-card").icon).toBe("heart");
    expect(docKind("passport").icon).toBe("globe");
    expect(docKind("licence").icon).toBe("car");
    expect(docKind("something-else").icon).toBe("file");
  });

  it("OCR is an optional adapter: the default is replaceable and a reading may be empty", async () => {
    expect(getOcr()).toBe(backendOcr);
    setOcr({ id: "test", read: async () => null });
    expect(await getOcr().read(new File(["x"], "a.png"))).toBeNull();
    setOcr(backendOcr);
  });
});
