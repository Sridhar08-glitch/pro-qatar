"use client";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useFmt } from "../kit";
import { getScoreHistory, type ScorePoint } from "./api";

export const TREND_DAYS = 90;

/** Pure geometry of the demo's trendSvg(): line through the recorded points, dot on the last one. Exported for tests. */
export function trendPath(values: number[], w = 110, h = 30): { d: string; last: [number, number] } {
  const mn = Math.min(...values) - 2;
  const mx = Math.max(...values) + 2;
  const pts = values.map((v, i) => [values.length === 1 ? w : (i / (values.length - 1)) * w, h - ((v - mn) / (mx - mn)) * h] as [number, number]);
  return { d: pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" "), last: pts[pts.length - 1] as [number, number] };
}

/** Score trend of the overview: recorded daily readings only (nothing back-filled). Honest empty state until there is history. */
export function ScoreTrend() {
  const t = useTranslations("company.trust.trend");
  const f = useFmt();
  const q = useQuery({ queryKey: ["company", "compliance-history", TREND_DAYS], queryFn: ({ signal }) => getScoreHistory(TREND_DAYS, signal) });
  if (q.isLoading) return <div className="trend" data-testid="trend-loading"><span className="muted">{t("loading")}</span></div>;
  if (q.isError || !q.data) return <div className="trend" data-testid="trend-error"><span className="muted">{t("unavailable")}</span></div>;
  const h = q.data;
  const pts: ScorePoint[] = h.points;
  if (!h.enough_history || pts.length < 2) {
    return (
      <div className="trend" data-testid="trend-empty" role="note">
        <span>{h.first_recorded ? t("emptySince", { date: f.date(h.first_recorded) }) : t("empty")}</span>
      </div>
    );
  }
  const { d, last } = trendPath(pts.map((p) => p.score));
  const first = pts[0] as ScorePoint;
  const change = h.change ?? (pts[pts.length - 1] as ScorePoint).score - first.score;
  const summary = t("summary", { count: pts.length, days: f.num(h.days), from: f.num(first.score), to: f.num((pts[pts.length - 1] as ScorePoint).score) });
  return (
    <div className="trend" data-testid="trend-chart">
      <svg viewBox="0 0 110 30" role="img" aria-label={summary} style={f.ar ? { transform: "scaleX(-1)" } : undefined}>
        <title>{summary}</title>
        <path d={d} fill="none" stroke="var(--maroon-700)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={last[0]} cy={last[1]} r={3.5} fill="var(--maroon-700)" />
      </svg>
      <span>
        {change === 0 ? t("flat") : change > 0 ? t("up", { n: change }) : t("down", { n: -change })} · {t("period", { days: f.num(h.days) })}
      </span>
    </div>
  );
}
