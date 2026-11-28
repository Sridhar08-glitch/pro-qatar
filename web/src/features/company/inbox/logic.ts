import type { DocumentSlot, ServiceRequest } from "@/lib/api/types";
import type { CompanyRole } from "../CompanyProvider";

export const ROLE_ORDER: CompanyRole[] = ["owner", "admin", "hr", "manager", "finance", "employee"];
export const INVITE_ROLES: CompanyRole[] = ["admin", "hr", "manager", "finance", "employee"];

/** Rows of the roles matrix shown in the team screen: label id -> permissions that grant it (any of). */
export const MATRIX: { id: string; perms: string[] }[] = [
  { id: "create", perms: ["requests.create"] },
  { id: "approve", perms: ["requests.approve"] },
  { id: "pay", perms: ["billing.pay"] },
  { id: "employees", perms: ["employees.manage"] },
  { id: "reports", perms: ["reports.view"] },
  { id: "team", perms: ["team.manage"] },
];
export function allowed(matrix: Record<string, string[]> | undefined, role: string, perms: string[]): boolean {
  const have = matrix?.[`client:${role}`] ?? [];
  return perms.some((p) => have.includes(p));
}

// ---- approvals
export function approvalBuckets(requests: ServiceRequest[]): { pending: ServiceRequest[]; decided: ServiceRequest[] } {
  const withApproval = requests.filter((r) => r.approval && r.approval.status !== "none");
  return { pending: withApproval.filter((r) => r.approval.status === "pending"), decided: withApproval.filter((r) => r.approval.status !== "pending") };
}

// ---- updates
export function updateTone(severity: string): "bad" | "warn" | "info" {
  return severity === "critical" || severity === "high" ? "bad" : severity === "important" || severity === "medium" ? "warn" : "info";
}
export function groupAuthorities(updates: { authority: { code: string } }[]): { code: string; n: number }[] {
  const m = new Map<string, number>();
  for (const u of updates) m.set(u.authority.code, (m.get(u.authority.code) ?? 0) + 1);
  return [...m].map(([code, n]) => ({ code, n }));
}

// ---- requested documents
export type SlotFilter = "all" | "todo" | "review" | "approved";
export const isTodo = (d: Pick<DocumentSlot, "status">) => d.status === "requested" || d.status === "rejected";
export const isReview = (d: Pick<DocumentSlot, "status">) => d.status === "uploaded" || d.status === "under_review";
export const isDone = (d: Pick<DocumentSlot, "status">) => d.status === "approved" || d.status === "waived";
export function slotFilter(f: SlotFilter): (d: Pick<DocumentSlot, "status">) => boolean {
  return f === "todo" ? isTodo : f === "review" ? isReview : f === "approved" ? isDone : () => true;
}
export interface SlotGroup {
  key: string;
  kind: "request" | "update" | "none";
  id: string | number | null;
  slots: DocumentSlot[];
}
/** Groups slots by request ref or by government update id (slots without it go to a "not linked" group). */
export function groupSlots(slots: DocumentSlot[], by: "request" | "update"): SlotGroup[] {
  const m = new Map<string, SlotGroup>();
  for (const d of slots) {
    let key: string;
    let kind: SlotGroup["kind"];
    let id: string | number | null;
    if (by === "update") {
      kind = d.update_id ? "update" : "none";
      id = d.update_id;
      key = d.update_id ? `u:${d.update_id}` : "none";
    } else if (d.request) {
      kind = "request";
      id = d.request;
      key = `r:${d.request}`;
    } else if (d.update_id) {
      kind = "update";
      id = d.update_id;
      key = `u:${d.update_id}`;
    } else {
      kind = "none";
      id = null;
      key = "none";
    }
    const g = m.get(key) ?? { key, kind, id, slots: [] };
    g.slots.push(d);
    m.set(key, g);
  }
  return [...m.values()];
}
export function slotCounts(slots: DocumentSlot[]) {
  return { todo: slots.filter(isTodo).length, review: slots.filter(isReview).length, approved: slots.filter(isDone).length };
}
