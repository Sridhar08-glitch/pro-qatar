"use client";
import { useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cx } from "@/lib/util/cx";
import { Icon } from "../icons";
import { FieldShell, fieldStyles as s, useFieldIds, type FieldMeta } from "./Field";

export interface ComboItem {
  value: string;
  label: string;
  hint?: string;
  /** Extra text matched by the search (names in both languages, codes). */
  keywords?: string;
}
export interface ComboboxProps extends FieldMeta {
  items: readonly ComboItem[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  id?: string;
  maxResults?: number;
}

export function matchItems(items: readonly ComboItem[], query: string, max = 50): ComboItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items.slice(0, max);
  return items.filter((i) => `${i.label} ${i.keywords ?? ""} ${i.hint ?? ""}`.toLowerCase().includes(q)).slice(0, max);
}

/** ARIA 1.2 combobox with listbox popup: type to search, arrows to move, Enter to choose, Esc to close. */
export function Combobox({ items, value, onChange, placeholder, maxResults = 50, id, ...meta }: ComboboxProps) {
  const t = useTranslations("form");
  const ids = useFieldIds(id, meta);
  const listId = useId();
  const selected = items.find((i) => i.value === value) ?? null;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => matchItems(items, query, maxResults), [items, query, maxResults]);
  const shown = open ? query : (selected?.label ?? "");
  const choose = (it: ComboItem) => {
    onChange(it.value);
    setQuery("");
    setOpen(false);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, Math.max(matches.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const it = matches[active];
      if (it) choose(it);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
      setQuery("");
    }
  };
  return (
    <FieldShell meta={meta} ids={ids}>
      <div
        className={s.combo}
        ref={wrap}
        onBlur={(e) => {
          if (!wrap.current?.contains(e.relatedTarget as Node | null)) {
            setOpen(false);
            setQuery("");
          }
        }}
      >
        <div className={s.affix}>
          <Icon name="search" size={18} />
          <input
            id={ids.id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
            aria-invalid={meta.error ? true : undefined}
            aria-describedby={ids.describedBy}
            className={cx(s.input)}
            placeholder={placeholder}
            value={shown}
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActive(0);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKey}
          />
        </div>
        {open ? (
          <ul id={listId} role="listbox" className={s.list} aria-label={t("results")}>
            {matches.length === 0 ? (
              <li className={s.none} role="presentation">
                {t("noResults")}
              </li>
            ) : (
              matches.map((it, i) => (
                <li key={it.value} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={s.opt2} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(it)} onMouseEnter={() => setActive(i)}>
                  <span>{it.label}</span>
                  {it.hint ? <span className={s.hint2}>{it.hint}</span> : null}
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>
    </FieldShell>
  );
}
