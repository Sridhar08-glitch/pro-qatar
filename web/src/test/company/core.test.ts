import { describe, expect, it } from "vitest";
import { laneOf } from "@/features/company/core/docKinds";
import { matchesFilter, openRequestFor, renewHref } from "@/features/company/core/hooks";
import type { RadarItem } from "@/features/company/core/api";
import { dayTone, dayUrg } from "@/features/company/kit";
import { handleMock } from "@/mocks/backend";
import type { ServiceRequest } from "@/lib/api/types";

const req = (p: Partial<ServiceRequest>): ServiceRequest => ({ ref: "PQ-1", service: { id: "rp-renew", name: { en: "x", ar: "x" }, authority: "MOI", category: "residence" }, bundle: null, status: "in-progress", approval: { status: "none" }, items: [], subjects: [{ employee_id: 4, family_member_id: null, name: "A" }], ...p }) as ServiceRequest;
const item = (p: Partial<RadarItem>): RadarItem => ({ document_id: 1, document_type: "qid", name: { en: "QID", ar: "QID" }, owner: "A", employee_id: 4, family_member_id: null, expiry_date: "2026-12-01", days_left: 5, urgency: "d7", renewal_service: "rp-renew", renewable: true, ...p });

describe("company core logic", () => {
  it("filters requests by what needs attention", () => {
    expect(matchesFilter(req({ status: "needs-docs" }), "action")).toBe(true);
    expect(matchesFilter(req({ approval: { status: "pending" }, status: "on-hold" }), "action")).toBe(true);
    expect(matchesFilter(req({ approval: { status: "pending" }, status: "on-hold" }), "progress")).toBe(false);
    expect(matchesFilter(req({ status: "ready" }), "ready")).toBe(true);
    expect(matchesFilter(req({ status: "done" }), "done")).toBe(true);
  });
  it("finds the open request that already covers a radar item", () => {
    expect(openRequestFor([req({})], item({}))?.ref).toBe("PQ-1");
    expect(openRequestFor([req({ status: "done" })], item({}))).toBeUndefined();
    expect(openRequestFor([req({})], item({ employee_id: 9 }))).toBeUndefined();
  });
  it("builds the prefilled wizard link", () => {
    expect(renewHref({ renewal_service: "hc-renew", employee_id: 3 })).toBe("/company/requests/new?service=hc-renew&employee=3");
    expect(renewHref({ renewal_service: null, employee_id: 3 })).toBeNull();
  });
  it("puts documents in radar lanes and tones by urgency", () => {
    expect(laneOf({ document_type: "cr", employee_id: null, family_member_id: null })).toBe("company");
    expect(laneOf({ document_type: "health-card", employee_id: 1, family_member_id: null })).toBe("health");
    expect(dayTone(-1)).toBe("bad");
    expect(dayTone(20)).toBe("warn");
    expect(dayUrg(60)).toBe("watch");
  });
  it("mock: compliance answers with a score for a company member", async () => {
    const login = await handleMock({ method: "POST", path: "/auth/login", query: new URLSearchParams(), token: null, json: { identifier: "owner@example.test", password: "Demo#2026" } });
    const token = (login.body as { access: string }).access;
    const r = await handleMock({ method: "GET", path: "/compliance", query: new URLSearchParams(), token });
    expect((r.body as { score: number }).score).toBeGreaterThan(0);
  });
});
