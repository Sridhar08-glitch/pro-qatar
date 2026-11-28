import type { Role, Workspace } from "./roles";
import { COMPANY_ROLES, STAFF_ROLES } from "./roles";
import type { IconName } from "@/components/ui/icons";

export type Area = "site" | "company" | "personal" | "staff" | "auth";

export interface NavMeta {
  /** Message key under "nav.sections". */
  section: string;
  icon: IconName;
  /** Shown in the mobile bottom tab bar (personal app). */
  tab?: boolean;
}

export interface RouteDef {
  /** Stable id, also the message key under "routes" (dot path). */
  id: string;
  /** Next.js style path with [param] segments. */
  path: string;
  area: Area;
  /** Roles allowed. Undefined: public (site, auth). */
  roles?: readonly Role[];
  nav?: NavMeta;
  /** True once a real implementation replaced the placeholder. */
  implemented?: boolean;
}

const companyAll = COMPANY_ROLES;
const staffAll = STAFF_ROLES;
const hrUp = ["company_owner", "company_admin", "company_hr", "company_manager"] as const;
const individual = ["individual", "employee"] as const;
const mgrUp = ["staff_manager", "staff_admin"] as const;

const r = (id: string, path: string, area: Area, extra: Partial<RouteDef> = {}): RouteDef => ({ id, path, area, ...extra });

export const ROUTES: readonly RouteDef[] = [
  // ---- public website (site)
  r("site.home", "/", "site", { implemented: true }),
  r("site.services", "/services", "site", { implemented: true }),
  r("site.serviceDetail", "/services/[slug]", "site", { implemented: true }),
  r("site.packs", "/packs", "site", { implemented: true }),
  r("site.journeys", "/journeys", "site", { implemented: true }),
  r("site.estimator", "/estimator", "site", { implemented: true }),
  r("site.track", "/track", "site", { implemented: true }),
  r("site.updates", "/updates", "site", { implemented: true }),
  r("site.pricing", "/pricing", "site", { implemented: true }),
  r("site.trust", "/trust", "site", { implemented: true }),
  r("site.partners", "/partners", "site", { implemented: true }),
  r("site.faq", "/faq", "site", { implemented: true }),
  r("site.contact", "/contact", "site", { implemented: true }),

  // ---- auth
  r("auth.login", "/login", "auth", { implemented: true }),
  r("auth.registerCompany", "/register/company", "auth", { implemented: true }),
  r("auth.registerIndividual", "/register/individual", "auth", { implemented: true }),
  r("auth.forgotPassword", "/forgot-password", "auth", { implemented: true }),
  r("auth.resetPassword", "/reset-password", "auth", { implemented: true }),
  r("auth.acceptInvite", "/accept-invite", "auth", { implemented: true }),
  r("auth.employeeLink", "/employee-link/[token]", "auth", { implemented: true }),

  // ---- company dashboard
  r("company.overview", "/company/overview", "company", { roles: companyAll, nav: { section: "workspace", icon: "home" }, implemented: true }),
  r("company.requests", "/company/requests", "company", { roles: companyAll, nav: { section: "workspace", icon: "file" } }),
  r("company.requestDetail", "/company/requests/[ref]", "company", { roles: companyAll }),
  r("company.requestsNew", "/company/requests/new", "company", { roles: hrUp }),
  r("company.services", "/company/services", "company", { roles: companyAll, nav: { section: "workspace", icon: "flag" }, implemented: true }),
  r("company.employees", "/company/employees", "company", { roles: hrUp, nav: { section: "workspace", icon: "users" }, implemented: true }),
  r("company.employeeDetail", "/company/employees/[id]", "company", { roles: hrUp, implemented: true }),
  r("company.documents", "/company/documents", "company", { roles: companyAll, nav: { section: "workspace", icon: "stamp" }, implemented: true }),
  r("company.requestedDocuments", "/company/requested-documents", "company", { roles: companyAll, nav: { section: "workspace", icon: "upload" }, implemented: true }),
  r("company.updates", "/company/updates", "company", { roles: companyAll, nav: { section: "workspace", icon: "sparkle" }, implemented: true }),
  r("company.renewals", "/company/renewals", "company", { roles: companyAll, nav: { section: "workspace", icon: "calendar" }, implemented: true }),
  r("company.billing", "/company/billing", "company", { roles: ["company_owner", "company_admin", "company_finance"], nav: { section: "money", icon: "wallet" }, implemented: true }),
  r("company.messages", "/company/messages", "company", { roles: companyAll, nav: { section: "money", icon: "chat" }, implemented: true }),
  r("company.reports", "/company/reports", "company", { roles: companyAll, nav: { section: "money", icon: "chart" }, implemented: true }),
  r("company.team", "/company/team", "company", { roles: ["company_owner", "company_admin", "company_manager"], nav: { section: "company", icon: "shield" }, implemented: true }),
  r("company.teamApprovals", "/company/team/approvals", "company", { roles: ["company_owner", "company_admin", "company_manager"], implemented: true }),
  r("company.settings", "/company/settings", "company", { roles: ["company_owner", "company_admin"], nav: { section: "company", icon: "settings" }, implemented: true }),

  // ---- individual app
  r("personal.home", "/me/home", "personal", { roles: individual, nav: { section: "main", icon: "home", tab: true }, implemented: true }),
  r("personal.applications", "/me/applications", "personal", { roles: individual, nav: { section: "main", icon: "file", tab: true }, implemented: true }),
  r("personal.applicationDetail", "/me/applications/[ref]", "personal", { roles: individual, implemented: true }),
  r("personal.apply", "/me/apply", "personal", { roles: ["individual"], nav: { section: "main", icon: "plus", tab: true }, implemented: true }),
  r("personal.documents", "/me/documents", "personal", { roles: individual, nav: { section: "main", icon: "id", tab: true }, implemented: true }),
  r("personal.requestedDocuments", "/me/requested-documents", "personal", { roles: individual, nav: { section: "more", icon: "upload" }, implemented: true }),
  r("personal.updates", "/me/updates", "personal", { roles: individual, nav: { section: "more", icon: "sparkle" }, implemented: true }),
  r("personal.family", "/me/family", "personal", { roles: ["individual"], nav: { section: "more", icon: "users" }, implemented: true }),
  r("personal.payments", "/me/payments", "personal", { roles: ["individual"], nav: { section: "more", icon: "receipt" }, implemented: true }),
  r("personal.messages", "/me/messages", "personal", { roles: individual, nav: { section: "more", icon: "chat" }, implemented: true }),
  r("personal.profile", "/me/profile", "personal", { roles: individual, nav: { section: "more", icon: "user" }, implemented: true }),

  // ---- staff console
  r("staff.overview", "/staff/overview", "staff", { roles: staffAll, nav: { section: "work", icon: "home" }, implemented: true }),
  r("staff.workQueue", "/staff/work-queue", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "work", icon: "flag" }, implemented: true }),
  r("staff.requestDetail", "/staff/requests/[ref]", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], implemented: true }),
  r("staff.companies", "/staff/companies", "staff", { roles: staffAll, nav: { section: "work", icon: "building" }, implemented: true }),
  r("staff.companyDetail", "/staff/companies/[id]", "staff", { roles: staffAll, implemented: true }),
  r("staff.expiryRadar", "/staff/expiry-radar", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "work", icon: "bell" }, implemented: true }),
  r("staff.updates", "/staff/updates", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "work", icon: "sparkle" }, implemented: true }),
  r("staff.updatesNew", "/staff/updates/new", "staff", { roles: ["staff_manager", "staff_admin"], implemented: true }),
  r("staff.updateDetail", "/staff/updates/[id]", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], implemented: true }),
  r("staff.updatesCompliance", "/staff/updates/compliance", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], implemented: true }),
  r("staff.signatures", "/staff/signatures", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "work", icon: "stamp" }, implemented: true }),
  r("staff.signatureDetail", "/staff/signatures/[ref]", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], implemented: true }),
  r("staff.documentsReview", "/staff/documents-review", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "work", icon: "check-circle" }, implemented: true }),
  r("staff.feeLedger", "/staff/fee-ledger", "staff", { roles: ["staff_finance", "staff_manager", "staff_admin"], nav: { section: "money", icon: "receipt" }, implemented: true }),
  r("staff.upsell", "/staff/upsell", "staff", { roles: ["staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "money", icon: "trending" }, implemented: true }),
  r("staff.services", "/staff/services", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "manage", icon: "stamp" }, implemented: true }),
  r("staff.bundles", "/staff/bundles", "staff", { roles: ["staff_officer", "staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "manage", icon: "briefcase" }, implemented: true }),
  r("staff.team", "/staff/team", "staff", { roles: ["staff_senior_officer", "staff_manager", "staff_admin"], nav: { section: "manage", icon: "users" }, implemented: true }),
  r("staff.partners", "/staff/partners", "staff", { roles: mgrUp, nav: { section: "manage", icon: "link" }, implemented: true }),
  r("staff.audit", "/staff/audit", "staff", { roles: mgrUp, nav: { section: "manage", icon: "eye" }, implemented: true }),
  r("staff.settingsIntegrations", "/staff/settings/integrations", "staff", { roles: ["staff_finance", "staff_admin"], nav: { section: "manage", icon: "link" }, implemented: true }),
  r("staff.settingsBusiness", "/staff/settings/business", "staff", { roles: ["staff_manager", "staff_admin"], nav: { section: "manage", icon: "building" }, implemented: true }),
  r("staff.platform", "/staff/platform", "staff", { roles: ["staff_admin"], nav: { section: "manage", icon: "settings" }, implemented: true }),
];

export function routesOf(area: Area): RouteDef[] {
  return ROUTES.filter((x) => x.area === area);
}

function toRegex(path: string): RegExp {
  const src = path
    .split("/")
    .map((seg) => (seg.startsWith("[") ? "[^/]+" : seg.replace(/[.*+?^${}()|\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${src}/?$`);
}

const COMPILED = ROUTES.map((def) => ({ def, re: toRegex(def.path) }));

/** Static segments win over dynamic ones (requests/new before requests/[ref]). */
export function matchRoute(pathname: string): RouteDef | undefined {
  const hits = COMPILED.filter((c) => c.re.test(pathname));
  hits.sort((a, b) => (a.def.path.includes("[") ? 1 : 0) - (b.def.path.includes("[") ? 1 : 0));
  return hits[0]?.def;
}

export function areaOfPath(pathname: string): Area {
  if (pathname === "/company" || pathname.startsWith("/company/")) return "company";
  if (pathname === "/me" || pathname.startsWith("/me/")) return "personal";
  if (pathname === "/staff" || pathname.startsWith("/staff/")) return "staff";
  const authPrefixes = ["/login", "/register", "/forgot-password", "/reset-password", "/accept-invite", "/employee-link"];
  return authPrefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ? "auth" : "site";
}

export function workspaceOfArea(area: Area): Workspace | undefined {
  return area === "company" ? "company" : area === "personal" ? "personal" : area === "staff" ? "staff" : undefined;
}

/** Fills [param] segments: href("/company/requests/[ref]", { ref: "PQ-1" }). */
export function href(path: string, params: Record<string, string> = {}): string {
  return path.replace(/\[(\w+)\]/g, (_, k: string) => encodeURIComponent(params[k] ?? ""));
}
