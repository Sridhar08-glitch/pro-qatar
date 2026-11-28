import { describe, expect, it } from "vitest";
import type { RadarItem } from "@/features/company/money/api";
import { buildIcs, eventsByDay, icsItems, urgencyClass } from "@/features/company/money/ics";
import { dayTone } from "@/features/company/kit";

const item = (id: number, date: string, days: number, owner: string | null = "Ahmed Ibrahim"): RadarItem => ({
  document_id: id,
  document_type: "qid",
  name: { en: "QID", ar: "الهوية" },
  owner,
  employee_id: 1,
  family_member_id: null,
  expiry_date: date,
  days_left: days,
  urgency: "d30",
  renewal_service: "rp-renew",
  renewable: true,
});

describe("ICS export", () => {
  it("builds a valid calendar with one all-day event and a 30-day alarm per item", () => {
    const ics = buildIcs([{ id: 9, date: "2026-12-05", title: "Ahmed, QID; renewal" }], new Date("2026-11-26T10:00:00Z"));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261205");
    expect(ics).toContain("SUMMARY:Ahmed\\, QID\\; renewal");
    expect(ics).toContain("TRIGGER:-P30D");
    expect(ics).toContain("DTSTAMP:20261126T100000Z");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(1);
  });
  it("an empty list still yields a valid calendar", () => {
    expect(buildIcs([])).toBe("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ProQatar//Expiry Radar//EN\r\nEND:VCALENDAR\r\n");
  });
  it("only exports upcoming items inside the window", () => {
    const rows = icsItems([item(1, "2026-11-20", -6), item(2, "2026-12-05", 9), item(3, "2027-09-01", 280)], (i) => String(i.document_id), 180);
    expect(rows.map((r) => r.id)).toEqual([2]);
  });
});

describe("calendar mapping", () => {
  it("groups radar items by day of the visible month", () => {
    const ev = eventsByDay([item(1, "2026-12-05", 9), item(2, "2026-12-05", 9), item(3, "2026-12-20", 24), item(4, "2027-01-02", 37)], 2026, 11);
    expect(Object.keys(ev).sort()).toEqual(["20", "5"]);
    expect(ev[5]).toHaveLength(2);
  });
  it("uses the demo urgency thresholds 7/30/90", () => {
    expect([-3, 7, 8, 30, 31, 90, 91].map(urgencyClass)).toEqual(["crit", "crit", "soon", "soon", "watch", "watch", "ok"]);
    expect([7, 30, 90, 120].map(dayTone)).toEqual(["bad", "warn", "info", "ok"]);
  });
});
