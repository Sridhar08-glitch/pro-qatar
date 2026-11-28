"use client";
import { useId, useState } from "react";
import { useLocale } from "next-intl";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import s from "./Charts.module.css";

export interface Datum {
  label: string;
  value: number;
  /** Optional second series value (e.g. our fee vs government fee). */
  value2?: number;
}

function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const n = max / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

interface Common {
  data: Datum[];
  /** Accessible description of the whole chart. */
  ariaLabel: string;
  height?: number;
  format?: (n: number) => string;
  series?: [string, string?];
}

/** In RTL the category axis runs right to left and the value axis sits on the right: data order is mirrored here. */
function useMirror<T>(items: T[]): { rtl: boolean; ordered: T[] } {
  const rtl = useLocale() === "ar";
  return { rtl, ordered: rtl ? [...items].reverse() : items };
}

function Tooltip({ tip }: { tip: { x: number; y: number; text: string } | null }) {
  if (!tip) return null;
  return (
    <div className={s.tip} style={{ left: `${tip.x}%`, top: `${tip.y}%` }} role="presentation">
      {tip.text}
    </div>
  );
}

export function BarChart({ data, ariaLabel, height = 220, format, series }: Common) {
  const locale = useLocale() as Locale;
  const f = format ?? ((n: number) => formatNumber(n, locale));
  const { rtl, ordered } = useMirror(data);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const W = 640;
  const padL = rtl ? 8 : 44;
  const padR = rtl ? 44 : 8;
  const padT = 12;
  const padB = 28;
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.value, d.value2 ?? 0)), 1));
  const innerW = W - padL - padR;
  const innerH = height - padT - padB;
  const slot = innerW / Math.max(ordered.length, 1);
  const two = data.some((d) => d.value2 !== undefined);
  const bw = Math.min(two ? 18 : 32, slot / (two ? 3 : 2));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((p) => p * max);
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const show = (d: Datum, cx: number, top: number) => setTip({ x: (cx / W) * 100, y: (top / height) * 100, text: `${d.label}: ${f(d.value)}${d.value2 !== undefined ? ` / ${f(d.value2)}` : ""}` });
  return (
    <figure className={s.chart} style={{ margin: 0 }}>
      <svg className={s.svg} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setTip(null)}>
        {ticks.map((tv) => (
          <g key={tv}>
            <line className={s.grid} x1={padL} x2={W - padR} y1={y(tv)} y2={y(tv)} />
            <text className={s.tick} x={rtl ? W - padR + 6 : padL - 6} y={y(tv) + 4} textAnchor={rtl ? "start" : "end"}>
              {f(tv)}
            </text>
          </g>
        ))}
        <line className={s.axis} x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} />
        {ordered.map((d, i) => {
          const cx = padL + slot * i + slot / 2;
          const x1 = two ? cx - bw - 1 : cx - bw / 2;
          return (
            <g key={d.label}>
              <rect className={s.bar} x={x1} y={y(d.value)} width={bw} height={Math.max(y(0) - y(d.value), 0)} rx={4} role="img" tabIndex={0} aria-label={`${d.label}: ${f(d.value)}`} onMouseEnter={() => show(d, cx, y(d.value))} onFocus={() => show(d, cx, y(d.value))} onBlur={() => setTip(null)} />
              {two && d.value2 !== undefined ? <rect className={`${s.bar} ${s.barAlt}`} x={cx + 1} y={y(d.value2)} width={bw} height={Math.max(y(0) - y(d.value2), 0)} rx={4} role="img" tabIndex={0} aria-label={`${d.label}: ${f(d.value2)}`} onMouseEnter={() => show(d, cx, y(d.value2 ?? 0))} onFocus={() => show(d, cx, y(d.value2 ?? 0))} onBlur={() => setTip(null)} /> : null}
              <text className={s.tick} x={cx} y={height - 8} textAnchor="middle">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} />
      {two && series ? (
        <figcaption className={s.legend}>
          <span>
            <i style={{ background: "var(--accent)" }} />
            {series[0]}
          </span>
          <span>
            <i style={{ background: "var(--gold-500)" }} />
            {series[1]}
          </span>
        </figcaption>
      ) : null}
    </figure>
  );
}

export function LineChart({ data, ariaLabel, height = 220, format }: Common) {
  const locale = useLocale() as Locale;
  const f = format ?? ((n: number) => formatNumber(n, locale));
  const { rtl, ordered } = useMirror(data);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const W = 640;
  const padL = rtl ? 12 : 44;
  const padR = rtl ? 44 : 12;
  const padT = 14;
  const padB = 28;
  const max = niceMax(Math.max(...data.map((d) => d.value), 1));
  const innerW = W - padL - padR;
  const innerH = height - padT - padB;
  const step = ordered.length > 1 ? innerW / (ordered.length - 1) : 0;
  const px = (i: number) => padL + step * i;
  const py = (v: number) => padT + innerH - (v / max) * innerH;
  const path = ordered.map((d, i) => `${i === 0 ? "M" : "L"}${px(i)},${py(d.value)}`).join(" ");
  const area = ordered.length ? `${path} L${px(ordered.length - 1)},${py(0)} L${px(0)},${py(0)} Z` : "";
  const ticks = [0, 0.5, 1].map((p) => p * max);
  return (
    <figure className={s.chart} style={{ margin: 0 }}>
      <svg className={s.svg} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setTip(null)}>
        {ticks.map((tv) => (
          <g key={tv}>
            <line className={s.grid} x1={padL} x2={W - padR} y1={py(tv)} y2={py(tv)} />
            <text className={s.tick} x={rtl ? W - padR + 6 : padL - 6} y={py(tv) + 4} textAnchor={rtl ? "start" : "end"}>
              {f(tv)}
            </text>
          </g>
        ))}
        <path className={s.area} d={area} />
        <path className={s.line} d={path} />
        {ordered.map((d, i) => (
          <g key={d.label}>
            <circle className={s.pt} cx={px(i)} cy={py(d.value)} r={4.5} role="img" tabIndex={0} aria-label={`${d.label}: ${f(d.value)}`} onMouseEnter={() => setTip({ x: (px(i) / W) * 100, y: (py(d.value) / height) * 100, text: `${d.label}: ${f(d.value)}` })} onFocus={() => setTip({ x: (px(i) / W) * 100, y: (py(d.value) / height) * 100, text: `${d.label}: ${f(d.value)}` })} onBlur={() => setTip(null)} />
            <text className={s.tick} x={px(i)} y={height - 8} textAnchor="middle">
              {d.label}
            </text>
          </g>
        ))}
      </svg>
      <Tooltip tip={tip} />
    </figure>
  );
}

export function Sparkline({ values, width = 96, height = 28, label }: { values: number[]; width?: number; height?: number; label: string }) {
  const rtl = useLocale() === "ar";
  const vs = rtl ? [...values].reverse() : values;
  const max = Math.max(...vs, 1);
  const min = Math.min(...vs, 0);
  const span = max - min || 1;
  const pts = vs.map((v, i) => `${(i / Math.max(vs.length - 1, 1)) * (width - 4) + 2},${height - 3 - ((v - min) / span) * (height - 6)}`);
  return (
    <svg className={s.spark} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <polyline points={pts.join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export interface Segment {
  label: string;
  value: number;
  color: string;
}
export function DonutChart({ segments, ariaLabel, size = 160, center }: { segments: Segment[]; ariaLabel: string; size?: number; center?: string }) {
  const id = useId();
  const locale = useLocale() as Locale;
  const total = segments.reduce((n, x) => n + x.value, 0) || 1;
  const r = size / 2 - 14;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <figure style={{ margin: 0, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ariaLabel} aria-describedby={`${id}-d`} style={{ transform: locale === "ar" ? "scaleX(-1)" : undefined }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-2)" strokeWidth={16} />
        {segments.map((sg) => {
          const len = (sg.value / total) * c;
          const el = <circle key={sg.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={sg.color} strokeWidth={16} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform={`rotate(-90 ${size / 2} ${size / 2})`} />;
          offset += len;
          return el;
        })}
        {center ? (
          <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className={s.tick} style={{ fontSize: 20, fontWeight: 750, fill: "var(--ink)", transform: locale === "ar" ? `scaleX(-1) translateX(-${size}px)` : undefined }}>
            {center}
          </text>
        ) : null}
      </svg>
      <figcaption id={`${id}-d`} className={s.legend} style={{ flexDirection: "column", gap: 6 }}>
        {segments.map((sg) => (
          <span key={sg.label}>
            <i style={{ background: sg.color }} />
            {sg.label}: {formatNumber(sg.value, locale)}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
