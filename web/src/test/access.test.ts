import { describe, expect, it } from "vitest";
import { decideAccess } from "@/lib/auth/guard";
import { matchRoute, ROUTES, href } from "@/config/routes";
import { homeFor, workspacesOf } from "@/config/roles";
import { readSession, signSession } from "@/lib/auth/session-cookie";
import { safeNext } from "@/lib/validation";
import fs from "node:fs";
import path from "node:path";

describe("route map", () => {
  it("has the routes of section 3 of the brief", () => {
    const count = (area: string) => ROUTES.filter((r) => r.area === area).length;
    expect(count("site")).toBe(13);
    expect(count("auth")).toBe(7);
    expect(count("company")).toBe(17);
    expect(count("personal")).toBe(11);
    expect(count("staff")).toBeGreaterThanOrEqual(19);
  });
  it("has a page file for every route", () => {
    const group: Record<string, string> = { site: "(site)", company: "(company)", personal: "(personal)", staff: "(staff)", auth: "(auth)" };
    for (const r of ROUTES) {
      const file = path.join(process.cwd(), "src/app", group[r.area]!, r.path === "/" ? "" : r.path, "page.tsx");
      expect(fs.existsSync(file), r.path).toBe(true);
    }
  });
  it("matches static segments before dynamic ones", () => {
    expect(matchRoute("/company/requests/new")?.id).toBe("company.requestsNew");
    expect(matchRoute("/company/requests/PQ-1")?.id).toBe("company.requestDetail");
    expect(matchRoute("/staff/updates/compliance")?.id).toBe("staff.updatesCompliance");
    expect(href("/company/requests/[ref]", { ref: "PQ-1" })).toBe("/company/requests/PQ-1");
  });
});

describe("route guard", () => {
  it("lets anyone open the public site and sends anonymous users to login with next", () => {
    expect(decideAccess("/services", null)).toEqual({ action: "allow" });
    expect(decideAccess("/me/home", null)).toEqual({ action: "redirect", to: "/login?next=%2Fme%2Fhome" });
  });
  it("sends signed-in users away from the sign-in screens but keeps invitation and employee links", () => {
    expect(decideAccess("/login", ["individual"])).toEqual({ action: "redirect", to: "/me/home" });
    expect(decideAccess("/accept-invite", ["individual"])).toEqual({ action: "allow" });
  });
  it("enforces roles per area and per route", () => {
    expect(decideAccess("/staff/overview", ["individual"])).toEqual({ action: "redirect", to: "/me/home" });
    expect(decideAccess("/company/billing", ["company_hr"])).toEqual({ action: "redirect", to: "/company/overview" });
    expect(decideAccess("/company/billing", ["company_finance"])).toEqual({ action: "allow" });
    expect(decideAccess("/staff/platform", ["staff_officer"])).toEqual({ action: "redirect", to: "/staff/overview" });
    expect(decideAccess("/staff/platform", ["staff_admin"])).toEqual({ action: "allow" });
    expect(decideAccess("/me/apply", ["employee"])).toEqual({ action: "redirect", to: "/me/home" });
  });
  it("derives workspaces and home by role", () => {
    expect(workspacesOf(["company_owner", "individual", "staff_admin"])).toEqual(["company", "personal", "staff"]);
    expect(homeFor(["staff_officer"])).toBe("/staff/overview");
  });
  it("only accepts same-origin next paths", () => {
    expect(safeNext("/me/home")).toBe("/me/home");
    expect(safeNext("//evil.example")).toBeNull();
    expect(safeNext("https://evil.example")).toBeNull();
  });
});

describe("signed session hint", () => {
  it("round-trips roles and rejects tampering and expiry", async () => {
    const v = await signSession(["company_owner", "individual"]);
    expect(await readSession(v)).toEqual({ roles: ["company_owner", "individual"] });
    const [payload, sig] = v.split(".");
    const forged = `${btoa(JSON.stringify({ r: ["staff_admin"], e: Date.now() + 1e9 })).replace(/=+$/, "")}.${sig}`;
    expect(await readSession(forged)).toBeNull();
    expect(await readSession(`${payload}.AAAA`)).toBeNull();
    expect(await readSession(await signSession(["individual"], -10))).toBeNull();
    expect(await readSession(undefined)).toBeNull();
  });
});
