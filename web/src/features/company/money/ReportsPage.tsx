"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { Menu } from "@/components/ui/Popover";
import { useToast } from "@/components/ui/Toast";
import { useCompany } from "../CompanyProvider";
import { Chip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Panel, dayTone, useFmt } from "../kit";
import { BarChart } from "./BarChart";
import { fetchBlob, getComplianceReport, getCostReport, getMonthsReport, saveBlob } from "./api";

const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export function ReportsPage() {
  const t = useTranslations("company.money.reports");
  const f = useFmt();
  const toast = useToast();
  const { companyId } = useCompany();
  const now = new Date();
  const [month, setMonth] = useState(ym(now));
  const months = Array.from({ length: 12 }, (_, i) => ym(new Date(now.getFullYear(), now.getMonth() - i, 1)));
  const comp = useQuery({ queryKey: ["company", companyId, "report", "compliance", month], queryFn: ({ signal }) => getComplianceReport(month, signal) });
  const cost = useQuery({ queryKey: ["company", companyId, "report", "cost"], queryFn: ({ signal }) => getCostReport(signal) });
  const per = useQuery({ queryKey: ["company", companyId, "report", "months"], queryFn: ({ signal }) => getMonthsReport(signal) });
  const monthLabel = (m: string) => f.date(`${m}-01`, "monthYear");
  const short = (m: string) => new Intl.DateTimeFormat(f.ar ? "ar-QA" : "en-GB", { month: "short" }).format(new Date(`${m}-01T12:00:00`));

  const csv = async (kind: "compliance" | "cost-per-employee" | "requests-per-month") => {
    try {
      const path = kind === "compliance" ? "/reports/compliance/" : kind === "cost-per-employee" ? "/reports/cost-per-employee/" : "/reports/requests-per-month/";
      const blob = await fetchBlob(path, { format: "csv", ...(kind === "compliance" ? { month } : {}) }, companyId);
      saveBlob(`${kind}${kind === "compliance" ? `-${month}` : ""}.csv`, blob);
      toast.success(t("csvDone"));
    } catch {
      toast.error(t("csvFailed"));
    }
  };

  const c = comp.data;
  const rawList = per.data?.months ?? [];
  // the last 12 calendar months, oldest first; months without activity are real zeros
  const mlist = [...months].reverse().map((m) => rawList.find((x) => x.month === m) ?? { month: m, requests: 0, total_minor: 0 });
  const top = (cost.data?.employees ?? []).slice(0, 7);
  const mx = top[0]?.total_minor ?? 1;
  const upcoming = (c?.calendar_90_days ?? []).filter((i) => i.days_left >= 0 && i.days_left <= 90);
  const nothing = !comp.isLoading && !cost.isLoading && !per.isLoading && rawList.length === 0 && (cost.data?.employees.length ?? 0) === 0 && !c;

  return (
    <>
      <style>{`@media print { body * { visibility: hidden !important; } .paper-print, .paper-print * { visibility: visible !important; } .paper-print { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none; border: 0; } }`}</style>
      <PageHead title={t("title")} sub={t("sub")}>
        <label className="field" style={{ minWidth: 190 }}>
          <span className="sr-only">{t("month")}</span>
          <select className="input" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={t("month")}>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </label>
        <Menu
          label={t("exportCsv")}
          items={[
            { id: "c", label: t("csvCompliance"), icon: "download", onSelect: () => void csv("compliance") },
            { id: "e", label: t("csvCost"), icon: "download", onSelect: () => void csv("cost-per-employee") },
            { id: "m", label: t("csvMonths"), icon: "download", onSelect: () => void csv("requests-per-month") },
          ]}
          trigger={(p) => <Button variant="ghost" icon="download" iconEnd="chevron-down" {...p}>{t("exportCsv")}</Button>}
        />
        <Button icon="download" onClick={() => window.print()} disabled={!c}>{t("printPdf")}</Button>
      </PageHead>
      {comp.isLoading || cost.isLoading || per.isLoading ? <LoadingBlock rows={4} /> : null}
      {comp.isError && cost.isError && per.isError ? <ErrorBlock onRetry={() => { void comp.refetch(); void cost.refetch(); void per.refetch(); }} /> : null}
      {nothing ? <EmptyBlock icon="chart" title={t("emptyTitle")} text={t("emptyText")} /> : null}
      <div className="g12">
        {mlist.length ? (
          <Panel className="s7" title={t("requestsPerMonth")} sub={t("sourceNote")}>
            <BarChart vals={mlist.map((x) => x.requests)} labels={mlist.map((x) => short(x.month))} label={t("requestsPerMonth")} />
          </Panel>
        ) : null}
        {c ? (
          <Panel className="s5" title={t("thisMonth")} sub={monthLabel(c.month)}>
            <div className="fee" data-testid="month-stats">
              <div><span>{t("opened")}</span><span className="num">{f.num(c.requests_opened)}</span></div>
              <div><span>{t("completed")}</span><span className="num">{f.num(c.requests_completed)}</span></div>
              <div className="t"><span>{t("spent")}</span><span className="num">{f.money(c.spent_minor)}</span></div>
            </div>
            <p className="small muted" style={{ marginTop: 10 }}>{t("spentNote")}</p>
          </Panel>
        ) : null}
        {mlist.length ? (
          <Panel className="s7" title={t("spendPerMonth")}>
            <BarChart vals={mlist.map((x) => x.total_minor)} labels={mlist.map((x) => short(x.month))} label={t("spendPerMonth")} money />
          </Panel>
        ) : null}
        {top.length ? (
          <Panel className="s5" title={t("costPerEmployee")} sub={cost.data ? t("avg", { amount: f.money(cost.data.average_minor) }) : undefined}>
            <div className="hbar" data-testid="cost-bars">
              {top.map((e) => (
                <div className="r" key={e.employee_id}>
                  <span>{e.name}</span>
                  <div className="bar"><i style={{ width: `${(e.total_minor / mx) * 100}%` }} /></div>
                  <span className="v">{f.money(e.total_minor)}</span>
                </div>
              ))}
            </div>
          </Panel>
        ) : null}
        {c ? (
          <div className="s12">
            <div className="sec-t">{t("previewTitle")}</div>
            <article className="paper paper-print" aria-label={t("previewTitle")} data-testid="report-paper">
              <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div className="eyebrow">{t("previewTitle")}</div>
                  <h3>{c.company}</h3>
                  <div className="muted small">{monthLabel(c.month)}</div>
                </div>
                <Icon name="shield" size={36} />
              </div>
              <div className="rule" />
              <div className="grid4">
                <div><b>{f.num(c.score)}/100</b><span>{t("score")}</span></div>
                <div><b>{f.num(c.requests_opened)}</b><span>{t("opened")}</span></div>
                <div><b>{f.num(c.counts.expiring)}</b><span>{t("expiring")}</span></div>
                <div><b>{f.money(c.spent_minor)}</b><span>{t("spent")}</span></div>
              </div>
              <h4 style={{ fontSize: 14, margin: "14px 0 6px" }}>{t("next90")}</h4>
              {upcoming.length ? (
                <table>
                  <thead><tr><th scope="col">{t("item")}</th><th scope="col">{t("date")}</th><th scope="col">{t("left")}</th></tr></thead>
                  <tbody>
                    {upcoming.slice(0, 10).map((i) => (
                      <tr key={i.document_id}>
                        <td>{i.owner ? `${i.owner} · ` : ""}{f.L(i.name)}</td>
                        <td>{f.date(i.expiry_date)}</td>
                        <td><Chip tone={dayTone(i.days_left)} sm>{f.dword(i.days_left)}</Chip></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="small muted">{t("nothingExpiring")}</p>}
              {c.fix.length ? (
                <>
                  <h4 style={{ fontSize: 14, margin: "18px 0 6px" }}>{t("toFix")}</h4>
                  <table><tbody>{c.fix.map((x) => <tr key={x.document_id}><td>{x.owner} · {f.L(x.document_name)}</td><td style={{ textAlign: "end" }}>{f.whenTxt(x.days_left)}</td></tr>)}</tbody></table>
                </>
              ) : null}
              {top.length ? (
                <>
                  <h4 style={{ fontSize: 14, margin: "18px 0 6px" }}>{t("costPerEmployee")}</h4>
                  <table><tbody>{top.slice(0, 5).map((e) => <tr key={e.employee_id}><td>{e.name}</td><td style={{ textAlign: "end" }}>{f.money(e.total_minor)}</td></tr>)}</tbody></table>
                </>
              ) : null}
            </article>
          </div>
        ) : null}
      </div>
    </>
  );
}
