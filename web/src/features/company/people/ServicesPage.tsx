"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { PriceTag } from "@/components/ui/PriceTag";
import { useCatalogue } from "@/hooks/useCatalogue";
import { api } from "@/lib/api";
import { results } from "@/lib/api/mappers";
import type { Bundle, Page, Service, ServiceRequest } from "@/lib/api/types";
import { Av, Chip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Panel, dayTone, useFmt } from "../kit";
import { useCan, useCompany } from "../CompanyProvider";
import { useEmployees, type Employee } from "./api";
import { phaseIndex } from "./logic";

interface Registration {
  number: string | null;
  expiry_date: string | null;
  days_left: number | null;
}
interface CompanyRegs {
  registrations: Record<string, Registration | null>;
}
/** Company registration -> the renewal service that renews it. */
const REG_SERVICE: Record<string, string> = { cr: "cr-renew", licence: "cl-renew", establishment: "est-renew", chamber: "chamber-renew", tax: "tax-return" };

/** What to suggest for an employee from the days left on their documents (same rule as the demo). */
export function suggestFor(e: Employee, lifecyclePhaseItems: string[]): string[] {
  if (e.status === "new") return ["medical-fit", "rp-new", "hc-new", "wps"];
  const out: string[] = [];
  if ((e.qid.days_left ?? 999) <= 90) out.push("rp-renew");
  if ((e.health_card.days_left ?? 999) <= 90) out.push("hc-renew");
  if ((e.passport.days_left ?? 999) <= 180) out.push("rp-passport");
  return [...out, ...lifecyclePhaseItems].filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
}

type Tab = "company" | "employee" | "bundles";

export function ServicesPage() {
  const t = useTranslations("company.people.journey");
  const f = useFmt();
  const can = useCan();
  const { companyId } = useCompany();
  const cat = useCatalogue({ audience: "company" });
  const [tab, setTab] = useState<Tab>("company");
  const [co, setCo] = useState(0);
  const [emp, setEmp] = useState(0);
  const canRequest = can("requests.create");
  const regs = useQuery({ queryKey: ["company", companyId, "company-regs"], queryFn: ({ signal }) => api<CompanyRegs>("/company/", { signal }), enabled: !!companyId });
  const open = useQuery({
    queryKey: ["company", companyId, "requests", "open"],
    queryFn: ({ signal }) => api<Page<ServiceRequest> | ServiceRequest[]>("/requests/", { query: { open: 1, page_size: 200 }, signal }).then(results),
    enabled: !!companyId,
  });
  const employees = useEmployees({ ordering: "next_expiry" });

  const lc = cat.catalogue?.lifecycles;
  const dueOf = (id: string): number | null => {
    const key = Object.keys(REG_SERVICE).find((k) => REG_SERVICE[k] === id);
    const r = key ? regs.data?.registrations?.[key] : null;
    return r?.days_left ?? null;
  };
  const openFor = (id: string) => open.data?.find((r) => r.service?.id === id);

  const Card = ({ id }: { id: string }) => {
    const s: Service | undefined = cat.byId.get(id);
    if (!s) return null;
    const dd = dueOf(id);
    const op = openFor(id);
    const chip = op ? (
      <Link className="chip info" href={`/company/requests/${op.ref}`}>{t("inProgress", { ref: op.ref })}</Link>
    ) : dd !== null && dd <= 120 ? (
      <Chip tone={dayTone(dd)}>{f.whenTxt(dd)}</Chip>
    ) : (
      <Chip tone="plain">{t("available")}</Chip>
    );
    const days = s.days.min !== null && s.days.max !== null ? t("daysRange", { min: f.num(s.days.min), max: f.num(s.days.max) }) : t("daysTbc");
    return (
      <div className="card pad jr" data-testid={`journey-${id}`}>
        <div className="row" style={{ alignItems: "flex-start", gap: 10 }}>
          <b className="grow" style={{ lineHeight: 1.35 }}>{f.L(s.name)}</b>
          {chip}
        </div>
        <div className="small muted">{s.authority.code} · {days}</div>
        <div className="small">
          {s.our_fee.status === "set" && s.our_fee.amount_minor !== null ? <span>{t("ourFee", { amount: f.money(s.our_fee.amount_minor) })}</span> : <span>{t("quote")}</span>}
          {" · "}
          <PriceTag amountMinor={s.gov_fee.estimate_minor} status={s.gov_fee.status} compact />
        </div>
        {canRequest ? (
          <Link className={`btn ${dd !== null && dd <= 60 && !op ? "primary" : "soft"} sm`} href={`/company/requests/new?svc=${id}`} style={{ justifySelf: "start" }}>
            {t("request")}
          </Link>
        ) : null}
      </div>
    );
  };

  const PhaseBar = ({ list, value, onPick, cur }: { list: { id: string; name: { en: string; ar: string }; services: string[] }[]; value: number; onPick: (i: number) => void; cur: number }) => (
    <ol className="lcbar">
      {list.map((p, i) => (
        <li key={p.id}>
          <button type="button" aria-pressed={value === i} className={i === cur ? "cur" : ""} onClick={() => onPick(i)}>
            <span className="n">{cur >= 0 && i < cur ? <Icon name="check" size={14} /> : f.num(i + 1)}</span>
            <span>
              <b>{f.L(p.name)}</b>
              <small>{t("serviceCount", { count: p.services.length })}</small>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );

  const next = Object.entries(REG_SERVICE)
    .map(([key, svc]) => ({ svc, days: regs.data?.registrations?.[key]?.days_left ?? null }))
    .filter((x): x is { svc: string; days: number } => x.days !== null && x.days <= 90)
    .sort((a, b) => a.days - b.days);

  const loading = cat.isLoading;
  const tabs: [Tab, string][] = [["company", t("tabCompany")], ["employee", t("tabEmployee")], ["bundles", t("tabBundles")]];
  const bundles: Bundle[] = (cat.catalogue?.bundles ?? []).filter((b) => b.active);
  const serviceCount = (cat.catalogue?.services ?? []).filter((s) => s.co).length;

  return (
    <div>
      <PageHead title={t("title")} sub={t("sub")}>
        {canRequest ? (
          <Link className="btn primary" href="/company/requests/new">
            <Icon name="search" size={16} />
            {t("browse", { count: serviceCount })}
          </Link>
        ) : null}
      </PageHead>
      <div className="tabbar" role="tablist" aria-label={t("title")}>
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`jr-tab-${id}`} aria-selected={tab === id} aria-controls="jr-panel" onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div id="jr-panel" role="tabpanel" aria-labelledby={`jr-tab-${tab}`}>
        {loading ? <LoadingBlock rows={3} /> : null}
        {cat.isError ? <ErrorBlock onRetry={() => void cat.refetch()} /> : null}
        {lc && tab === "company" ? (
          <>
            {next.length ? (
              <div className="note" style={{ marginBottom: 18 }}>
                <span className="ico"><Icon name="sparkle" size={20} /></span>
                <div>
                  <b>{t("nextTitle")}</b>
                  {next.map((n) => (
                    <div key={n.svc} style={{ marginTop: 4 }}>
                      {f.L(cat.byId.get(n.svc)?.name)}: {f.whenTxt(n.days)}{" "}
                      {canRequest ? (
                        <Link href={`/company/requests/new?svc=${n.svc}`}><b>{t("requestNow")}</b></Link>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <PhaseBar list={lc.company} value={co} onPick={setCo} cur={-1} />
            <div className="g12" style={{ marginTop: 16 }}>
              {(lc.company[co]?.services ?? []).map((id) => (
                <div key={id} className="s4"><Card id={id} /></div>
              ))}
            </div>
          </>
        ) : null}
        {lc && tab === "employee" ? (
          <>
            <PhaseBar list={lc.employee} value={emp} onPick={setEmp} cur={-1} />
            <div className="g12" style={{ margin: "16px 0" }}>
              {(lc.employee[emp]?.services ?? []).map((id) => (
                <div key={id} className="s4"><Card id={id} /></div>
              ))}
            </div>
            <Panel title={t("whereTitle")} sub={t("whereSub")}>
              {employees.isLoading ? <LoadingBlock rows={2} /> : null}
              {employees.isError ? <ErrorBlock onRetry={() => void employees.refetch()} /> : null}
              {employees.isSuccess && employees.data.length === 0 ? (
                <EmptyBlock icon="users" title={t("noEmployees")} text={t("noEmployeesText")} action={can("employees.manage") ? <Button href="/company/employees">{t("goEmployees")}</Button> : undefined} />
              ) : null}
              {(employees.data ?? []).map((e) => {
                const phases = lc.employee;
                const idx = phaseIndex(phases, e.lifecycle_phase);
                const sg = suggestFor(e, phases[idx]?.services ?? []).slice(0, 2);
                return (
                  <div className="nx" key={e.id}>
                    <Av name={f.L(e.name)} />
                    <div className="t">
                      <b>{f.L(e.name)}</b>
                      <small>{t("phase", { phase: f.L(phases[idx]?.name) })}</small>
                    </div>
                    <div className="row wrap" style={{ justifyContent: "flex-end" }}>
                      {sg.map((sid) => (
                        <Link key={sid} className="chip info" href={`/company/requests/new?svc=${sid}&emp=${e.id}`} style={{ textDecoration: "none" }}>
                          {f.L(cat.byId.get(sid)?.name) || sid}
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </Panel>
          </>
        ) : null}
        {lc && tab === "bundles" ? (
          bundles.length === 0 ? (
            <EmptyBlock icon="briefcase" title={t("noBundles")} text={t("noBundlesText")} />
          ) : (
            <div className="g12">
              {bundles.map((b) => (
                <div key={b.id} className="s4">
                  <div className="card pad jr" data-testid={`bundle-${b.id}`}>
                    <div className="row" style={{ gap: 12 }}>
                      <span style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "var(--maroon-50)", color: "var(--maroon-700)" }}>
                        <Icon name={b.icon} size={22} />
                      </span>
                      <b className="grow" style={{ lineHeight: 1.3 }}>{f.L(b.name)}</b>
                    </div>
                    <ul className="small" style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 2, listStyle: "disc" }}>
                      {b.items.map((i) => (
                        <li key={i}>{f.L(cat.byId.get(i)?.name) || i}</li>
                      ))}
                    </ul>
                    <div className="small">
                      {b.estimate && !b.estimate.fee_to_confirm && !b.estimate.gov_fee_to_confirm ? (
                        <>
                          <PriceTag amountMinor={b.estimate.total_minor} status="indicative" compact />
                          {b.discount_pct > 0 ? <> <Chip tone="ok" sm>−{f.num(b.discount_pct)}%</Chip></> : null}
                        </>
                      ) : (
                        <span className="muted">{b.estimate?.fee_to_confirm ? t("quote") : t("toConfirm")}</span>
                      )}
                    </div>
                    {canRequest ? (
                      <Link className="btn primary sm" href={`/company/requests/new?bundle=${b.id}`} style={{ justifySelf: "start" }}>
                        {t("startBundle")}
                      </Link>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}
