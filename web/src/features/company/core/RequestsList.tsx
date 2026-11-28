"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { requestTitle } from "@/lib/api/types";
import { useCan } from "../CompanyProvider";
import { Av, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Seg, useFmt } from "../kit";
import { matchesFilter, useCompanyRequests, useRequestCounts, type ReqFilter } from "./hooks";
import { MiniTrack, ReqStatusChip } from "./RequestParts";

const FILTERS: ReqFilter[] = ["all", "action", "progress", "ready", "done"];

/** Requests list: search, filter by what needs attention, table with the stage tracker, status, expected date and total. */
export function RequestsList() {
  const t = useTranslations("company.core.requests");
  const f = useFmt();
  const can = useCan();
  const router = useRouter();
  const q = useCompanyRequests();
  const [filter, setFilter] = useState<ReqFilter>("all");
  const [term, setTerm] = useState("");
  const counts = useRequestCounts(q.data);
  const rows = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (q.data ?? []).filter((r) => {
      if (!matchesFilter(r, filter)) return false;
      if (!needle) return true;
      const hay = [r.ref, requestTitle(r).en, requestTitle(r).ar, ...r.subjects.map((s) => s.name), r.owner.name].join(" ").toLowerCase();
      return hay.includes(needle);
    });
  }, [q.data, filter, term]);

  return (
    <>
      <PageHead title={t("title")} sub={t("sub")}>
        {can("requests.create") ? (
          <Link className="btn primary" href="/company/requests/new">
            <Icon name="plus" size={16} />
            {t("new")}
          </Link>
        ) : null}
      </PageHead>
      {q.isLoading ? <LoadingBlock rows={4} /> : null}
      {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
      {q.data && q.data.length === 0 ? (
        <EmptyBlock
          icon="file"
          title={t("emptyTitle")}
          text={t("emptyText")}
          action={can("requests.create") ? <Link className="btn primary sm" href="/company/requests/new">{t("new")}</Link> : undefined}
        />
      ) : null}
      {q.data && q.data.length > 0 ? (
        <div className="card">
          <div className="toolbar">
            <div className="search">
              <Icon name="search" size={18} />
              <input className="input" type="search" placeholder={t("searchPlaceholder")} aria-label={t("search")} value={term} onChange={(e) => setTerm(e.target.value)} />
            </div>
            <Seg value={filter} onChange={setFilter} label={t("filter")} options={FILTERS.map((id) => ({ id, label: t(`f.${id}`), n: counts[id] }))} />
          </div>
          <div aria-live="polite" className="sr-only">{t("shown", { count: rows.length })}</div>
          {rows.length === 0 ? (
            <div className="empty">
              <h3>{t("noMatch")}</h3>
              <p>{t("noMatchText")}</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table rt">
                <caption className="sr-only">{t("title")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("col.request")}</th>
                    <th scope="col">{t("col.stage")}</th>
                    <th scope="col">{t("col.status")}</th>
                    <th scope="col">{t("col.expected")}</th>
                    <th scope="col" style={{ textAlign: "end" }}>{t("col.total")}</th>
                    <th scope="col" className="hide-sm">{t("col.officer")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const who = r.subjects[0]?.name ?? r.owner.name;
                    const extra = r.subjects.length > 1 ? ` +${f.num(r.subjects.length - 1)}` : "";
                    const stageLabel = f.L(r.stages.find((s) => s.n === r.stage)?.label);
                    return (
                      <tr key={r.ref} className="tr-click" data-testid={`request-row-${r.ref}`} onClick={() => router.push(`/company/requests/${r.ref}`)}>
                        <td className="full">
                          <div className="who">
                            <Av name={who} />
                            <div>
                              <b>
                                <Link className="linkbtn rowlink" href={`/company/requests/${r.ref}`} onClick={(e) => e.stopPropagation()}>
                                  {f.L(requestTitle(r))}
                                </Link>
                                {r.bundle ? <span className="chip gold sm plain"> {t("bundle")} · {f.num(r.items.filter((i) => i.status === "done").length)}/{f.num(r.items.length)}</span> : null}
                              </b>
                              <span>
                                <span className="mono">{r.ref}</span> · {who}
                                {extra}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td data-l={t("col.stage")}>
                          <div className="cell-d">
                            <MiniTrack stage={r.stage} done={r.status === "done"} label={t("stageOf", { n: r.stage })} />
                            <small>
                              {f.num(r.stage)}/{f.num(6)} · {stageLabel}
                            </small>
                          </div>
                        </td>
                        <td data-l={t("col.status")}>
                          <ReqStatusChip r={r} />
                        </td>
                        <td data-l={t("col.expected")}>
                          {r.status === "done" ? <span className="muted">{t("closed")} {f.date(r.closed_at)}</span> : r.eta_date ? f.date(r.eta_date) : <span className="muted">{t("etaTbc")}</span>}
                        </td>
                        <td data-l={t("col.total")} style={{ textAlign: "end" }} className="num">
                          <b>{f.money(r.fees.total_minor)}</b>
                        </td>
                        <td className="hide-sm">{r.officer ? (f.ar && r.officer.name_ar ? r.officer.name_ar : r.officer.name) : <span className="muted">{t("unassigned")}</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}
