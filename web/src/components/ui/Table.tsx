"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cx } from "@/lib/util/cx";
import type { SortState } from "./datagrid";
import s from "./Table.module.css";

export interface Column<T> {
  key: string;
  header: ReactNode;
  /** Plain text used as the data-label in card mode. Defaults to the key. */
  label?: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  numeric?: boolean;
}
export interface TableProps<T> {
  columns: Column<T>[];
  rows: readonly T[];
  getId: (row: T) => string;
  caption: string;
  sort?: SortState | null;
  onSort?: (key: string) => void;
  selectable?: boolean;
  selected?: ReadonlySet<string>;
  onToggleRow?: (id: string) => void;
  onToggleAll?: () => void;
  allSelected?: boolean;
  onRowClick?: (row: T) => void;
  /** Collapse rows into cards on phones (default true). */
  responsive?: boolean;
  empty?: ReactNode;
}

export function Table<T>({ columns, rows, getId, caption, sort, onSort, selectable, selected, onToggleRow, onToggleAll, allSelected, onRowClick, responsive = true, empty }: TableProps<T>) {
  const t = useTranslations("table");
  if (rows.length === 0 && empty) return <>{empty}</>;
  return (
    <div className={cx(s.wrap, responsive && s.cards)}>
      <table className={s.table}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {selectable ? (
              <th scope="col" className={s.check}>
                <input type="checkbox" aria-label={t("selectAll")} checked={!!allSelected} onChange={onToggleAll} />
              </th>
            ) : null}
            {columns.map((c) => {
              const active = sort?.key === c.key ? sort : null;
              return (
                <th key={c.key} scope="col" className={cx(c.numeric && s.num)} aria-sort={active ? (active.dir === "asc" ? "ascending" : "descending") : c.sortable ? "none" : undefined}>
                  {c.sortable && onSort ? (
                    <button type="button" className={s.sortBtn} onClick={() => onSort(c.key)}>
                      {c.header}
                      <span className={s.arrow} aria-hidden="true">
                        {active ? (active.dir === "asc" ? "▲" : "▼") : "⇅"}
                      </span>
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const id = getId(row);
            const isSel = selected?.has(id);
            return (
              <tr key={id} aria-selected={selectable ? !!isSel : undefined} className={cx(onRowClick && s.rowLink)} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                {selectable ? (
                  <td className={s.check} data-label="">
                    <input type="checkbox" aria-label={t("selectRow")} checked={!!isSel} onChange={() => onToggleRow?.(id)} onClick={(e) => e.stopPropagation()} />
                  </td>
                ) : null}
                {columns.map((c) => (
                  <td key={c.key} data-label={c.label ?? (typeof c.header === "string" ? c.header : c.key)} className={cx(c.numeric && s.num)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
