"use client";
import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import type { RadarItem } from "./api";
import { docKind, urgOf } from "./ui";

const PTS: [number, number][] = [[0, 0.1], [7, 0.2], [30, 0.45], [60, 0.68], [90, 0.86], [120, 1]];
function frac(d0: number): number {
  const d = Math.max(d0, 0);
  if (d >= 120) return 1;
  for (let i = 1; i < PTS.length; i++) {
    const a = PTS[i - 1] as [number, number];
    const b = PTS[i] as [number, number];
    if (d <= b[0]) return a[1] + ((d - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  }
  return 1;
}
const COLOR = { bad: "var(--bad)", warn: "#c47a00", info: "var(--info)", ok: "var(--ok)" } as const;

/** The Expiry Radar: rings at 7/30/60/90 days, one dot per document (closer to the centre = sooner), collision-relaxed like the demo. */
export function RadarChart({ items, onSelect }: { items: RadarItem[]; onSelect: (item: RadarItem) => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const uid = useId().replace(/:/g, "");
  const R = 150;
  const c = 170;
  const n = items.length;
  const start = -Math.PI / 2 + 0.5;
  const pts = items.map((d, i) => ({ a: start + (i / Math.max(n, 1)) * Math.PI * 2, r: Math.max(frac(d.days_left) * R, 40) }));
  for (let it = 0; it < 60; it++)
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const pi = pts[i]!;
        const pj = pts[j]!;
        if (Math.hypot(Math.cos(pi.a) * pi.r - Math.cos(pj.a) * pj.r, Math.sin(pi.a) * pi.r - Math.sin(pj.a) * pj.r) < 38) {
          pj.a += 0.08;
          pj.r = Math.min(R - 16, pj.r + 1.2);
        }
      }
  return (
    <svg viewBox="0 0 340 340" role="group" aria-label={t("radar.title")}>
      <defs>
        <radialGradient id={`rg-${uid}`}>
          <stop offset="0" stopColor="var(--bad)" stopOpacity=".16" />
          <stop offset="1" stopColor="var(--bad)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`sw-${uid}`} x1="0" x2="1">
          <stop offset="0" stopColor="var(--brand)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--brand)" stopOpacity=".22" />
        </linearGradient>
      </defs>
      <circle cx={c} cy={c} r={R} fill="var(--surface-2)" stroke="var(--line)" />
      <circle cx={c} cy={c} r={frac(30) * R} fill={`url(#rg-${uid})`} />
      {[7, 30, 60, 90].map((d) => (
        <g key={d}>
          <circle className="rg" cx={c} cy={c} r={+(frac(d) * R).toFixed(1)} />
          <text className="rz" x={c} y={+(c - frac(d) * R - 3).toFixed(1)} textAnchor="middle">
            {t("radar.ring", { n: formatNumber(d, locale) })}
          </text>
        </g>
      ))}
      <path className="sweep" d={`M170 170 L320 170 A150 150 0 0 0 ${(170 + 150 * Math.cos(-0.6)).toFixed(1)} ${(170 + 150 * Math.sin(-0.6)).toFixed(1)} Z`} fill={`url(#sw-${uid})`} />
      <circle cx={c} cy={c} r={4} fill="var(--brand)" />
      {items.map((d, i) => {
        const u = urgOf(d.days_left);
        const p = pts[i]!;
        const x = c + Math.cos(p.a) * p.r;
        const y = c + Math.sin(p.a) * p.r;
        const col = COLOR[u.k];
        const label = `${d.owner}: ${pick(d.name, locale)}, ${d.days_left < 0 ? t("days.expiredAgo", { n: -d.days_left }) : t("days.left", { n: d.days_left })}`;
        return (
          <g
            key={d.document_id}
            className="rdot"
            tabIndex={0}
            role="button"
            transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
            aria-label={label}
            onClick={() => onSelect(d)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(d);
              }
            }}
          >
            <circle r={22} fill="transparent" />
            {u.k === "bad" ? <circle className="pulse" r={14} fill={col} opacity=".5" /> : null}
            <circle className="b f" r={14} fill={col} stroke="var(--surface)" strokeWidth={3} />
            <Icon name={docKind(d.document_type).icon} size={14} x={-7} y={-7} color="#fff" />
          </g>
        );
      })}
    </svg>
  );
}
