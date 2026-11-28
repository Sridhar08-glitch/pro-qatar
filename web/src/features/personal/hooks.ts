"use client";
import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { catalogueApi, requestsApi } from "@/lib/api";
import type { CataloguePayload, DocumentSlot, ServiceRequest } from "@/lib/api/types";
import { useAuth } from "@/components/auth/AuthProvider";
import * as p from "./api";

const on = (status: string) => status === "authenticated";

export function useRequestsList() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["requests"], queryFn: ({ signal }) => requestsApi.listRequests({}, signal), enabled: on(status) });
}
export function useSlots() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["slots"], queryFn: ({ signal }) => p.listSlots({}, signal), enabled: on(status), refetchInterval: 60_000 });
}
export function useUpdates() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["updates"], queryFn: ({ signal }) => p.listUpdates(signal), enabled: on(status), refetchInterval: 120_000 });
}
export function useDismissedUpdates(enabled: boolean) {
  const { status } = useAuth();
  return useQuery({ queryKey: ["updates-dismissed"], queryFn: ({ signal }) => p.listDismissedUpdates(signal), enabled: on(status) && enabled });
}
export function useRadar() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["radar"], queryFn: ({ signal }) => p.getRadar(400, signal), enabled: on(status) });
}
export function useVault() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["vault"], queryFn: ({ signal }) => p.listVault(signal), enabled: on(status) });
}
export function useFamily() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["family"], queryFn: ({ signal }) => p.listFamily(signal), enabled: on(status) });
}
export function useIndividual() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["individual"], queryFn: ({ signal }) => p.getIndividual(signal), enabled: on(status) });
}
export function usePrefs() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["prefs"], queryFn: ({ signal }) => p.getPrefs(signal), enabled: on(status) });
}

/** Slots the individual still has to act on (requested or rejected), earliest due date first. */
export function todoSlots(slots: DocumentSlot[] | undefined): DocumentSlot[] {
  return (slots ?? [])
    .filter((s) => s.status === "requested" || s.status === "rejected")
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
}

/** Counts for the navigation badges. */
export function useBadges() {
  const slots = useSlots();
  const updates = useUpdates();
  return useMemo(() => ({ todo: todoSlots(slots.data).length, newUpdates: (updates.data ?? []).filter((u) => !u.read).length }), [slots.data, updates.data]);
}

export function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => {
    for (const k of keys) void qc.invalidateQueries({ queryKey: [k] });
  };
}

/** Requests that are still open (stage < 6) and the person each one is for. */
export function isActive(r: ServiceRequest): boolean {
  return r.stage < 6 && r.status !== "done";
}
export function subjectOf(r: ServiceRequest, me: string): string {
  return r.subjects[0]?.name ?? me;
}

/** The whole catalogue (shared cache key with the apply flow). */
export function useCat(): { cat: CataloguePayload | undefined; isLoading: boolean } {
  const q = useQuery({ queryKey: ["catalogue"], queryFn: ({ signal }) => catalogueApi.getCatalogue(signal), staleTime: 10 * 60_000 });
  return { cat: q.data, isLoading: q.isLoading };
}

export function useSignatures() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["signatures"], queryFn: ({ signal }) => p.listSignatures(signal), enabled: on(status) });
}
export function useReminders() {
  const { status } = useAuth();
  return useQuery({ queryKey: ["reminders"], queryFn: ({ signal }) => p.listReminders(signal), enabled: on(status) });
}
export function useComplianceHistory(days = 90) {
  const { status } = useAuth();
  return useQuery({ queryKey: ["compliance-history", days], queryFn: ({ signal }) => p.getComplianceHistory(days, signal), enabled: on(status) });
}

/** Effective reminder of a target from the /reminders/ list: the document's own row, then the person's, then the account preference. */
export function effectiveReminder(list: p.ReminderList | undefined, docId: number | null, familyId: number | null | undefined, accountLead: number[]): { enabled: boolean; lead_days: number[]; own: boolean; source: "document" | "family_member" | "account" } {
  const rows = list?.results ?? [];
  const doc = docId !== null ? rows.find((r) => r.target.type === "document" && r.target.id === docId) : undefined;
  if (doc) return { enabled: doc.enabled, lead_days: doc.lead_days.length ? doc.lead_days : accountLead, own: true, source: "document" };
  const fam = familyId ? rows.find((r) => r.target.type === "family_member" && r.target.id === familyId) : undefined;
  if (fam) return { enabled: fam.enabled, lead_days: fam.lead_days.length ? fam.lead_days : accountLead, own: false, source: "family_member" };
  return { enabled: true, lead_days: list?.account_lead_days ?? accountLead, own: false, source: "account" };
}
