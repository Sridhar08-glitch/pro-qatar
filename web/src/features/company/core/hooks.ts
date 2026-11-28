"use client";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { notificationsApi, requestsApi } from "@/lib/api";
import type { ServiceRequest } from "@/lib/api/types";
import * as c from "./api";

/** Query hooks of the company core screens. Keys are scoped by the acting company through CompanyProvider (the whole cache is reset on a company switch). */
export const useCompliance = () => useQuery({ queryKey: ["company", "compliance"], queryFn: ({ signal }) => c.getCompliance(signal) });
export const useRadar = (within = 90) => useQuery({ queryKey: ["company", "radar", within], queryFn: ({ signal }) => c.getRadar(within, signal) });
export const useCompanyRequests = (q = "") => useQuery({ queryKey: ["company", "requests", q], queryFn: ({ signal }) => c.listCompanyRequests(q ? { q } : {}, signal) });
export const useCompanyRequest = (ref: string) => useQuery({ queryKey: ["company", "request", ref], queryFn: ({ signal }) => c.getCompanyRequest(ref, signal) });
export const useEmployeesLite = () => useQuery({ queryKey: ["company", "employees-lite"], queryFn: ({ signal }) => c.listEmployeesLite(signal) });
export const useOpenDocumentRequests = () => useQuery({ queryKey: ["company", "doc-requests-open"], queryFn: ({ signal }) => c.listOpenDocumentRequests(signal) });
export const useUpdatesFeed = () => useQuery({ queryKey: ["company", "updates-feed"], queryFn: ({ signal }) => c.listUpdates(signal) });
export const useActivity = () => useQuery({ queryKey: ["company", "activity"], queryFn: ({ signal }) => notificationsApi.listNotifications(signal) });
export const useWalletBalance = (enabled: boolean) => useQuery({ queryKey: ["company", "wallet"], queryFn: ({ signal }) => requestsApi.getWallet(signal), enabled });
export const useMessages = (ref: string) => useQuery({ queryKey: ["company", "messages", ref], queryFn: ({ signal }) => c.listMessages(ref, signal) });

/** Request filter groups used by the list and the overview (demo REQ_FILTERS). */
export type ReqFilter = "all" | "action" | "progress" | "ready" | "done";
export function matchesFilter(r: ServiceRequest, f: ReqFilter): boolean {
  switch (f) {
    case "all":
      return true;
    case "action":
      return r.status === "needs-docs" || r.approval.status === "pending";
    case "progress":
      return (r.status === "in-progress" || r.status === "waiting" || r.status === "on-hold") && r.approval.status !== "pending";
    case "ready":
      return r.status === "ready";
    case "done":
      return r.status === "done";
  }
}
export function useRequestCounts(list: ServiceRequest[] | undefined) {
  return useMemo(() => {
    const out: Record<ReqFilter, number> = { all: 0, action: 0, progress: 0, ready: 0, done: 0 };
    for (const r of list ?? []) (Object.keys(out) as ReqFilter[]).forEach((f) => { if (matchesFilter(r, f)) out[f] += 1; });
    return out;
  }, [list]);
}

/** Open request that already covers a radar item (so the UI shows "Track" instead of "Renew now"). */
export function openRequestFor(list: ServiceRequest[] | undefined, item: c.RadarItem): ServiceRequest | undefined {
  if (!item.renewal_service) return undefined;
  return (list ?? []).find(
    (r) =>
      r.status !== "done" &&
      (r.service?.id === item.renewal_service || r.items.some((i) => i.service === item.renewal_service)) &&
      (item.employee_id ? r.subjects.some((s) => s.employee_id === item.employee_id) : r.subjects.length === 0),
  );
}

/** Where "Renew now" goes: the new request wizard prefilled with the renewal service and the employee. */
export function renewHref(item: Pick<c.RadarItem, "renewal_service" | "employee_id">): string | null {
  if (!item.renewal_service) return null;
  const q = new URLSearchParams({ service: item.renewal_service });
  if (item.employee_id) q.set("employee", String(item.employee_id));
  return `/company/requests/new?${q.toString()}`;
}
