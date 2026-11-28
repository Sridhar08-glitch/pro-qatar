"use client";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { catalogueApi } from "@/lib/api";
import { results } from "@/lib/api/mappers";
import type { CataloguePayload, Service } from "@/lib/api/types";
import { catalogueKey } from "@/hooks/useCatalogue";
import * as site from "./api";
import type { EstimateItem, EstimateResult, PublicUpdate, ServiceDetailExtra } from "./api";

/** The whole catalogue. `initial` is the server-rendered copy: the page paints immediately and the client keeps it fresh. */
export function useSiteCatalogue(initial?: CataloguePayload | null) {
  const q = useQuery({ queryKey: catalogueKey, queryFn: ({ signal }) => catalogueApi.getCatalogue(signal), staleTime: 10 * 60_000, initialData: initial ?? undefined });
  const byId = useMemo(() => new Map((q.data?.services ?? []).map((s) => [s.id, s])), [q.data]);
  return { ...q, catalogue: q.data, byId };
}

export function usePublicUpdates(initial?: PublicUpdate[] | null) {
  return useQuery({
    queryKey: ["site", "public-updates"],
    queryFn: async ({ signal }) => results(await site.getPublicUpdates({}, signal)),
    staleTime: 5 * 60_000,
    initialData: initial ?? undefined,
  });
}

export function useServiceDetail(id: string | null, initial?: (Service & ServiceDetailExtra) | null) {
  return useQuery({ queryKey: ["site", "service", id], queryFn: ({ signal }) => site.getServiceDetail(id as string, signal), enabled: !!id, staleTime: 10 * 60_000, initialData: initial ?? undefined });
}

export function useModules() {
  return useQuery({ queryKey: ["site", "modules"], queryFn: async ({ signal }) => results(await site.getModules(signal)), staleTime: 30 * 60_000 });
}

export function usePolicies() {
  return useQuery({ queryKey: ["site", "policies"], queryFn: ({ signal }) => site.getPolicies(signal), staleTime: 10 * 60_000 });
}

/** Live price estimate from the API for a set of items (debounced). Never computed locally: the backend owns the maths. */
export function useEstimate(items: EstimateItem[], employees: number, enabled = true) {
  const key = JSON.stringify([items, employees]);
  const [debounced, setDebounced] = useState(key);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(key), 250);
    return () => clearTimeout(t);
  }, [key]);
  const parsed = JSON.parse(debounced) as [EstimateItem[], number];
  return useQuery<EstimateResult>({
    queryKey: ["site", "estimate", debounced],
    queryFn: ({ signal }) => site.estimate({ items: parsed[0], employees: parsed[1] }, signal),
    enabled: enabled && parsed[0].length > 0,
    placeholderData: (prev) => prev,
    staleTime: 60_000,
  });
}
