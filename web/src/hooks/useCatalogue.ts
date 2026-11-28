"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { catalogueApi } from "@/lib/api";
import type { CataloguePayload, Service } from "@/lib/api/types";
import { STORAGE_KEYS } from "@/config/constants";
import { DEFAULT_FILTERS, filterServices, type ServiceFilters } from "@/lib/catalogue/filter";
import type { Locale } from "@/lib/i18n/config";

export const catalogueKey = ["catalogue"] as const;

function readSet(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function writeSet(key: string, values: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    /* storage unavailable: favourites are a convenience only */
  }
}

/** Favourites and recently used services (per-browser conveniences, stored defensively). */
export function useServiceMemory() {
  const [favourites, setFavourites] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    setFavourites(readSet(STORAGE_KEYS.favourites));
    setRecent(readSet(STORAGE_KEYS.recent));
  }, []);
  const toggleFavourite = useCallback((id: string) => {
    setFavourites((cur) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      writeSet(STORAGE_KEYS.favourites, next);
      return next;
    });
  }, []);
  const markUsed = useCallback((id: string) => {
    setRecent((cur) => {
      const next = [id, ...cur.filter((x) => x !== id)].slice(0, 6);
      writeSet(STORAGE_KEYS.recent, next);
      return next;
    });
  }, []);
  return { favourites, favouriteSet: useMemo(() => new Set(favourites), [favourites]), recent, toggleFavourite, markUsed };
}

/**
 * All services with search, filters and favourites. `setFilter` merges a partial update.
 * `audience` pins the list for the individual app ("individual") or company dashboard ("company").
 */
export function useCatalogue(opts: { audience?: "company" | "individual"; initial?: Partial<ServiceFilters> } = {}) {
  const locale = useLocale() as Locale;
  const query = useQuery({ queryKey: catalogueKey, queryFn: ({ signal }) => catalogueApi.getCatalogue(signal), staleTime: 10 * 60_000 });
  const memory = useServiceMemory();
  const [filters, setFilters] = useState<ServiceFilters>({ ...DEFAULT_FILTERS, ...opts.initial, ...(opts.audience ? { audience: opts.audience } : {}) });
  const catalogue: CataloguePayload | undefined = query.data;
  const results: Service[] = useMemo(() => (catalogue ? filterServices(catalogue, filters, locale, memory.favouriteSet) : []), [catalogue, filters, locale, memory.favouriteSet]);
  const setFilter = useCallback((patch: Partial<ServiceFilters>) => setFilters((f) => ({ ...f, ...patch })), []);
  const reset = useCallback(() => setFilters({ ...DEFAULT_FILTERS, ...(opts.audience ? { audience: opts.audience } : {}) }), [opts.audience]);
  const byId = useMemo(() => new Map((catalogue?.services ?? []).map((s) => [s.id, s])), [catalogue]);
  return { ...query, catalogue, results, filters, setFilter, reset, byId, ...memory };
}

export function useService(idOrSlug: string | null | undefined): { service: Service | undefined; catalogue: CataloguePayload | undefined; isLoading: boolean } {
  const q = useQuery({ queryKey: catalogueKey, queryFn: ({ signal }) => catalogueApi.getCatalogue(signal), staleTime: 10 * 60_000 });
  const service = q.data?.services.find((s) => s.id === idOrSlug);
  return { service, catalogue: q.data, isLoading: q.isLoading };
}
