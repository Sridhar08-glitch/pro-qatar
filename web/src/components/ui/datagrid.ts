import { useMemo, useState } from "react";

export type SortDir = "asc" | "desc";
export interface SortState {
  key: string;
  dir: SortDir;
}

/** Stable sort by a comparator-aware accessor. Strings use locale compare; nullish values sort last. */
export function sortRows<T>(rows: readonly T[], sort: SortState | null, accessors: Record<string, (row: T) => string | number | null | undefined>, locale = "en"): T[] {
  if (!sort) return [...rows];
  const get = accessors[sort.key];
  if (!get) return [...rows];
  const factor = sort.dir === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, v: get(row) }))
    .sort((a, b) => {
      if (a.v == null && b.v == null) return a.index - b.index;
      if (a.v == null) return 1;
      if (b.v == null) return -1;
      const c = typeof a.v === "number" && typeof b.v === "number" ? a.v - b.v : String(a.v).localeCompare(String(b.v), locale, { numeric: true });
      return c === 0 ? a.index - b.index : c * factor;
    })
    .map((x) => x.row);
}

export function paginate<T>(rows: readonly T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Sort + page + selection state for a data grid. */
export function useGridState<T>(rows: readonly T[], opts: { accessors: Record<string, (row: T) => string | number | null | undefined>; pageSize?: number; initialSort?: SortState; getId: (row: T) => string; locale?: string }) {
  const { accessors, pageSize = 10, initialSort, getId, locale } = opts;
  const [sort, setSort] = useState<SortState | null>(initialSort ?? null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const sorted = useMemo(() => sortRows(rows, sort, accessors, locale), [rows, sort, accessors, locale]);
  const pages = pageCount(sorted.length, pageSize);
  const safePage = Math.min(page, pages);
  const visible = useMemo(() => paginate(sorted, safePage, pageSize), [sorted, safePage, pageSize]);
  const toggleSort = (key: string) => setSort((s) => (s?.key === key ? (s.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: "asc" }));
  const toggleRow = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(getId(r)));
  const toggleAllVisible = () =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (allVisibleSelected) visible.forEach((r) => next.delete(getId(r)));
      else visible.forEach((r) => next.add(getId(r)));
      return next;
    });
  return { sort, toggleSort, page: safePage, setPage, pages, visible, total: sorted.length, selected, toggleRow, toggleAllVisible, allVisibleSelected, clearSelection: () => setSelected(new Set()) };
}
