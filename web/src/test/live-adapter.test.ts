import { describe, expect, it } from "vitest";
import { fromLiveUser, liveRoles, type LiveUser } from "@/lib/api/live-adapter";
import { fromWireBusiness } from "@/lib/api/endpoints/system";

const base: LiveUser = { id: 7, email: "a@b.test", phone: "+97455512345", full_name: "Ali", kind: "client" };

describe("live API adapter (Django accounts)", () => {
  it("maps memberships, individual profile and staff role to app roles", () => {
    expect(liveRoles({ ...base, memberships: [{ company: { id: 1, name: "X" }, role: "owner" }], individual: { id: 2, name: "Ali" } })).toEqual(["company_owner", "individual"]);
    expect(liveRoles({ ...base, kind: "staff", staff_role: "senior_officer" })).toEqual(["staff_senior_officer"]);
    expect(liveRoles({ ...base, memberships: [{ company: { id: 1, name: "X" }, role: "employee" }] })).toEqual(["employee"]);
  });
  it("ignores unknown roles", () => {
    expect(liveRoles({ ...base, memberships: [{ company: { id: 1, name: "X" }, role: "nope" }] })).toEqual([]);
  });
  it("builds the app user with a localised company name", () => {
    const u = fromLiveUser({ ...base, memberships: [{ company: { id: 3, name: "Gulf Co", name_ar: "شركة الخليج" }, role: "finance" }], language: "ar" });
    expect(u).toMatchObject({ id: "7", name: "Ali", language: "ar", roles: ["company_finance"], company: { id: "3", name: { en: "Gulf Co", ar: "شركة الخليج" } } });
  });
});

describe("business profile adapter", () => {
  it("returns nulls (not made-up values) for missing facts", () => {
    const b = fromWireBusiness({ configured: false, trade_name: { en: null, ar: null }, phone: null, bank: null });
    expect(b).toMatchObject({ configured: false, name: null, phone: null, whatsapp: null, bank_details: null, address: null });
  });
  it("maps configured values", () => {
    const b = fromWireBusiness({ configured: true, trade_name: { en: "ProQatar", ar: "برو قطر" }, phone: "+974 4000 0000", bank: { bank_name: "B", account_name: "N", iban: "QA00" } });
    expect(b.name).toEqual({ en: "ProQatar", ar: "برو قطر" });
    expect(b.bank_details).toEqual({ bank: "B", account_name: "N", iban: "QA00", reference_rules: null });
  });
});
