"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/EmptyState";
import * as A from "./api";
import { Panel, QueryBoundary, Seg, css as s, useLoc } from "./kit";

const W = 560, H = 190, PL = 34, PR = 12, PT = 12, PB = 26;

/** Compliance score history of one company (GET /staff/companies/{id}/compliance-history/). Only recorded readings are drawn; with fewer than two there is an honest empty state. */
export function ComplianceTrend({ companyId }: { companyId: number | string }) {
  const t = useTranslations("staff.trend");
  const { n, d } = useLoc();
  const [days, setDays] = useState("90");
  const q = useQuery({ queryKey: ["staff", "company", String(companyId), "history", days], queryFn: ({ signal }) => A.getComplianceHistory(companyId, Number(days), signal) });
  const h = q.data;
  const pts = h?.points ?? [];
  const show = !!h && h.enough_history && pts.length >= 2;
  let chart = null;
  if (show) {
    const t0 = new Date(pts[0]!.date).getTime(), t1 = new Date(pts[pts.length - 1]!.date).getTime();
    const span = Math.max(1, t1 - t0);
    const x = (iso: string) => PL + ((new Date(iso).getTime() - t0) / span) * (W - PL - PR);
    const y = (v: number) => PT + (1 - v / 100) * (H - PT - PB);
    const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.score).toFixed(1)}`).join(" ");
    const first = pts[0]!, last = pts[pts.length - 1]!;
    chart = (
      <div className={s.trend}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("aria", { from: n(first.score), to: n(last.score), start: d(first.date), end: d(last.date) })}>
          {[0, 50, 100].map((v) => (<g key={v}><line className={s.gridl} x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} /><text className={s.axis} x={PL - 6} y={y(v) + 4} textAnchor="end">{n(v)}</text></g>))}
          <path className={s.ln} d={path} />
          {pts.map((p) => (<circle key={p.date} className={s.dot} cx={x(p.date)} cy={y(p.score)} r={pts.length > 40 ? 1.8 : 3.2}><title>{`${d(p.date)}: ${n(p.score)}`}</title></circle>))}
          <text className={s.axis} x={PL} y={H - 6}>{d(first.date)}</text>
          <text className={s.axis} x={W - PR} y={H - 6} textAnchor="end">{d(last.date)}</text>
        </svg>
        <p className={`${s.small} ${s.muted}`}>{h!.change === null || h!.change === 0 ? t("noChange") : h!.change > 0 ? t("up", { n: n(h!.change) }) : t("down", { n: n(-h!.change) })} · {t("readings", { n: pts.length })}</p>
      </div>
    );
  }
  return (
    <Panel title={t("title")} id="c-trend" right={<Seg label={t("range")} value={days} onChange={setDays} options={[["30", t("d30")], ["90", t("d90")], ["365", t("d365")]]} />}>
      <QueryBoundary q={q} rows={3}>
        {show ? chart : (
          <EmptyState icon="trending" title={t("emptyTitle")} text={h?.first_recorded ? t("emptyTextSince", { date: d(h.first_recorded) }) : t("emptyText")} />
        )}
      </QueryBoundary>
    </Panel>
  );
}
