import { areaOfPath, matchRoute } from "@/config/routes";
import { hasAnyRole, homeFor, type Role } from "@/config/roles";

export type GuardResult = { action: "allow" } | { action: "redirect"; to: string };

/** Pure routing decision shared by middleware and tests. */
export function decideAccess(pathname: string, roles: readonly Role[] | null): GuardResult {
  const area = areaOfPath(pathname);
  if (area === "site") return { action: "allow" };
  if (area === "auth") {
    // signed-in users do not need the sign-in screens (invitation and employee links stay reachable)
    const keep = pathname.startsWith("/accept-invite") || pathname.startsWith("/employee-link") || pathname.startsWith("/reset-password");
    if (roles && roles.length > 0 && !keep) return { action: "redirect", to: homeFor(roles) };
    return { action: "allow" };
  }
  if (!roles || roles.length === 0) return { action: "redirect", to: `/login?next=${encodeURIComponent(pathname)}` };
  const def = matchRoute(pathname);
  if (def && !hasAnyRole(roles, def.roles)) return { action: "redirect", to: homeFor(roles) };
  // area without a matching route definition: require at least the area family
  if (!def) {
    const family = area === "company" ? "company_" : area === "staff" ? "staff_" : "";
    const okFamily = family ? roles.some((r) => r.startsWith(family)) : roles.some((r) => r === "individual" || r === "employee");
    if (!okFamily) return { action: "redirect", to: homeFor(roles) };
  }
  return { action: "allow" };
}
