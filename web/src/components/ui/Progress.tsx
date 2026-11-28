import type { ReactNode } from "react";
import type { Tone } from "@/config/constants";
import { cx } from "@/lib/util/cx";
import s from "./Progress.module.css";

export interface ProgressBarProps {
  /** 0..100 */
  value: number;
  tone?: Extract<Tone, "ok" | "warn" | "bad" | "neutral">;
  label: string;
  className?: string;
}
export function ProgressBar({ value, tone = "neutral", label, className }: ProgressBarProps) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cx(s.bar, tone !== "neutral" && s[tone], className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <i style={{ width: `${v}%` }} />
    </div>
  );
}

export interface ProgressRingProps {
  value: number;
  size?: number;
  stroke?: number;
  label: string;
  tone?: "gold" | "ok" | "warn" | "bad" | "accent";
  children?: ReactNode;
}
const RING_COLOR = { gold: "var(--gold-500)", ok: "var(--ok-solid)", warn: "var(--warn-solid)", bad: "var(--bad-solid)", accent: "var(--accent)" } as const;
export function ProgressRing({ value, size = 120, stroke = 10, label, tone = "gold", children }: ProgressRingProps) {
  const v = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={s.ring} style={{ width: size, height: size }} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RING_COLOR[tone]} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: "stroke-dashoffset .4s var(--ease)" }} />
      </svg>
      <div className={s.ringval}>{children ?? <span style={{ fontSize: size / 3.2 }}>{Math.round(v)}</span>}</div>
    </div>
  );
}
