import { describe, expect, it } from "vitest";
import type { DocumentSlot, ServiceRequest } from "@/lib/api/types";
import { allowed, approvalBuckets, groupAuthorities, groupSlots, isDone, isReview, isTodo, slotCounts, slotFilter, updateTone } from "@/features/company/inbox/logic";

const slot = (id: number, status: DocumentSlot["status"], extra: Partial<DocumentSlot> = {}): DocumentSlot =>
  ({ id, request: null, update_id: null, status, name: { en: "x", ar: "x" }, ...extra }) as DocumentSlot;

describe("requested documents logic", () => {
  const slots = [slot(1, "requested", { request: "PQ-1" }), slot(2, "rejected", { request: "PQ-1" }), slot(3, "uploaded", { update_id: 9 }), slot(4, "under_review", { request: "PQ-2", update_id: 9 }), slot(5, "approved"), slot(6, "waived")];
  it("classifies statuses", () => {
    expect(slots.filter(isTodo).map((s) => s.id)).toEqual([1, 2]);
    expect(slots.filter(isReview).map((s) => s.id)).toEqual([3, 4]);
    expect(slots.filter(isDone).map((s) => s.id)).toEqual([5, 6]);
    expect(slotCounts(slots)).toEqual({ todo: 2, review: 2, approved: 2 });
  });
  it("filters", () => {
    expect(slots.filter(slotFilter("all"))).toHaveLength(6);
    expect(slots.filter(slotFilter("todo")).map((s) => s.id)).toEqual([1, 2]);
  });
  it("groups by request (falls back to update, then none) and by update", () => {
    const byReq = groupSlots(slots, "request");
    expect(byReq.map((g) => g.key)).toEqual(["r:PQ-1", "u:9", "r:PQ-2", "none"]);
    expect(byReq[0]?.slots).toHaveLength(2);
    const byUpd = groupSlots(slots, "update");
    expect(byUpd.map((g) => g.key)).toEqual(["none", "u:9"]);
    expect(byUpd.find((g) => g.key === "u:9")?.slots.map((s) => s.id)).toEqual([3, 4]);
  });
});

describe("approvals and roles logic", () => {
  const req = (ref: string, a: "pending" | "approved" | "rejected" | "none") => ({ ref, approval: { status: a } }) as ServiceRequest;
  it("splits pending from decided and ignores requests without approval", () => {
    const b = approvalBuckets([req("A", "pending"), req("B", "approved"), req("C", "none"), req("D", "rejected")]);
    expect(b.pending.map((r) => r.ref)).toEqual(["A"]);
    expect(b.decided.map((r) => r.ref)).toEqual(["B", "D"]);
  });
  it("reads the roles matrix returned by GET /auth/roles/", () => {
    const m = { "client:owner": ["team.manage", "requests.approve"], "client:finance": ["billing.pay"] };
    expect(allowed(m, "owner", ["team.manage"])).toBe(true);
    expect(allowed(m, "finance", ["requests.approve"])).toBe(false);
    expect(allowed(m, "viewer", ["team.manage"])).toBe(false);
    expect(allowed(undefined, "owner", ["team.manage"])).toBe(false);
  });
});

describe("updates logic", () => {
  it("maps severity to tone", () => {
    expect(updateTone("critical")).toBe("bad");
    expect(updateTone("important")).toBe("warn");
    expect(updateTone("info")).toBe("info");
  });
  it("counts updates per authority", () => {
    expect(groupAuthorities([{ authority: { code: "MOI" } }, { authority: { code: "MOL" } }, { authority: { code: "MOI" } }])).toEqual([{ code: "MOI", n: 2 }, { code: "MOL", n: 1 }]);
  });
});
