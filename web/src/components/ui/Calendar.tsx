"use client";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { intlLocale, toIsoDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";
import { IconButton } from "./Button";
import s from "./Calendar.module.css";

export interface CalendarEvent {
  tone: "ok" | "warn" | "bad" | "info";
  label: string;
}
export interface CalendarProps {
  /** Events by ISO date. */
  events?: Record<string, CalendarEvent[]>;
  selected?: string | null;
  onSelect?: (iso: string) => void;
  /** Initial month (any date inside it). */
  initialMonth?: Date;
  today?: Date;
}

/** Month grid, Sunday first (Qatar working week), localised names, mirrored automatically through the document direction. */
export function Calendar({ events = {}, selected, onSelect, initialMonth, today = new Date() }: CalendarProps) {
  const t = useTranslations("calendar");
  const locale = useLocale() as Locale;
  const [cursor, setCursor] = useState(() => {
    const d = initialMonth ?? today;
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const tag = intlLocale(locale);
  const title = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }).format(cursor);
  const dow = useMemo(() => {
    const base = new Date(2026, 0, 4); // a Sunday
    return Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(tag, { weekday: "short" }).format(new Date(base.getFullYear(), base.getMonth(), base.getDate() + i)));
  }, [tag]);
  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursor]);
  const todayIso = toIsoDate(today);
  const move = (delta: number) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1));
  const fmt = new Intl.DateTimeFormat(tag, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return (
    <div className={s.cal}>
      <div className={s.head}>
        <IconButton icon="chevron-right" label={t("prev")} onClick={() => move(-1)} className="flip-rtl" style={{ transform: locale === "ar" ? undefined : "scaleX(-1)" }} />
        <div className={s.title} aria-live="polite">
          {title}
        </div>
        <IconButton icon="chevron-right" label={t("next")} onClick={() => move(1)} style={{ transform: locale === "ar" ? "scaleX(-1)" : undefined }} />
      </div>
      <div className={s.grid} role="group" aria-label={title}>
        {dow.map((d) => (
          <div key={d} className={s.dow} aria-hidden="true">
            {d}
          </div>
        ))}
        {cells.map((d) => {
          const iso = toIsoDate(d);
          const ev = events[iso] ?? [];
          const inMonth = d.getMonth() === cursor.getMonth();
          return (
            <button
              key={iso}
              type="button"
              className={cx(s.day, !inMonth && s.out, iso === todayIso && s.today, iso === selected && s.sel)}
              aria-pressed={iso === selected}
              aria-label={`${fmt.format(d)}${ev.length ? `, ${ev.map((e) => e.label).join(", ")}` : ""}`}
              onClick={() => onSelect?.(iso)}
            >
              {new Intl.NumberFormat(tag).format(d.getDate())}
              <span className={s.dots} aria-hidden="true">
                {ev.slice(0, 3).map((e, i) => (
                  <i key={i} className={s[e.tone]} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
