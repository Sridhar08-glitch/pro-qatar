"use client";
import { useId, useRef, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { cx } from "@/lib/util/cx";
import s from "./Tabs.module.css";

export interface TabItem {
  id: string;
  label: ReactNode;
  count?: number;
}
export interface TabsProps {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  variant?: "pill" | "underline";
  /** Prefix for tab/panel ids so panels can reference tabs: use tabId(prefix, id) and panelId(prefix, id). */
  idPrefix?: string;
}
export const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const panelId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

/** WAI-ARIA tabs: roving tabindex, arrow keys (mirrored in RTL), Home/End. Selection follows focus. */
export function Tabs({ tabs, value, onChange, label, variant = "pill", idPrefix }: TabsProps) {
  const auto = useId();
  const prefix = idPrefix ?? auto;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rtl = useLocale() === "ar";
  const move = (to: number) => {
    const next = tabs[(to + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.id);
    refs.current[next.id]?.focus();
  };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const fwd = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    if (e.key === fwd) {
      e.preventDefault();
      move(i + 1);
    } else if (e.key === back) {
      e.preventDefault();
      move(i - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      move(0);
    } else if (e.key === "End") {
      e.preventDefault();
      move(tabs.length - 1);
    }
  };
  return (
    <div role="tablist" aria-label={label} className={cx(s.list, variant === "underline" && s.underline)}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[t.id] = el;
          }}
          role="tab"
          type="button"
          id={tabId(prefix, t.id)}
          aria-selected={t.id === value}
          aria-controls={idPrefix ? panelId(prefix, t.id) : undefined}
          tabIndex={t.id === value ? 0 : -1}
          className={s.tab}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => onKey(e, i)}
        >
          {t.label}
          {t.count !== undefined ? <span className={s.count}>{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
export function TabPanel({ prefix, id, active, children }: { prefix: string; id: string; active: boolean; children: ReactNode }) {
  return (
    <div role="tabpanel" id={panelId(prefix, id)} aria-labelledby={tabId(prefix, id)} hidden={!active} tabIndex={0}>
      {active ? children : null}
    </div>
  );
}
