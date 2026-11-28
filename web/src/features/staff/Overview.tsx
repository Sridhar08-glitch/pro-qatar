"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { BarChart } from "@/components/ui/charts/Charts";
import { formatMoney } from "@/lib/format";
import * as A from "./api";
import { MyTasks } from "./Tasks";
import { Callout, DaysChip, Kpi, PageHead, Panel, ScoreBar, css as s, useCan, useLoc } from "./kit";

/** The setup checklist from GET /staff/setup-checklist/: what is still missing before go-live, each item deep-linking to where it is fixed. */
const FIX: Record<string, string> = {
  business_profile: "/staff/settings/business", policies: "/staff/settings/business", service_fees: "/staff/services", card_provider: "/staff/settings/integrations",
  whatsapp: "/staff/settings/integrations", sms: "/staff/settings/integrations", email: "/staff/settings/integrations", staff: "/staff/team", demo_removed: "/staff/platform",
};
export function SetupChecklist() {
  const t = useTranslations("staff.setup");
  const { bi, n } = useLoc();
  const q = useQuery({ queryKey: ["staff", "setup"], queryFn: ({ signal }) => A.getSetup(signal), retry: false });
  if (q.isLoading || q.isError || !q.data) return null;
  const { items, done, total, ready } = q.data;
  return (
    <Panel title={t("title")} id="setup-title" right={<Badge tone={ready ? "ok" : "warn"}>{ready ? t("ready") : t("progress", { done: n(done), total: n(total) })}</Badge>}>
      <p className={`${s.small} ${s.muted}`} style={{ marginTop: 0 }}>{ready ? t("readyText") : t("sub")}</p>
      <span className={`${s.bar} ${ready ? s.ok : s.warn}`} role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} aria-label={t("title")}><i style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></span>
      <ul className={s.chk} style={{ marginTop: 12 }} data-testid="setup-items">
        {items.map((it) => (
          <li key={it.key} data-done={it.done}>
            <span className={`${s.chkI} ${it.done ? s.ok : ""}`}><Icon name={it.done ? "check" : "clock"} size={13} /></span>
            <span className={s.grow}>{bi(it.label)}{!it.done && it.key === "service_fees" && typeof it.demo === "number" && it.demo > 0 ? <span className={s.muted}> ({t("demoFees", { n: it.demo })})</span> : null}</span>
            {!it.done && FIX[it.key] ? <Link className={s.lnk} href={FIX[it.key]!}>{t("fix")}</Link> : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function Overview() {
  const t = useTranslations("staff.overview");
  const { bi, n, d, locale } = useLoc();
  const { user } = useAuth();
  const canWork = useCan("work");
  const canRadar = useCan("work");
  const canBilling = useCan("billing");
  const canWorkload = useCan("workload");
  const canAudit = useCan("audit");
  const canReports = useCan("reports");
  const board = useQuery({ queryKey: ["staff", "board", "ov"], queryFn: ({ signal }) => A.getBoard({ page_size: 200 }, signal), enabled: canWork, retry: false });
  const stuck = useQuery({ queryKey: ["staff", "stuck"], queryFn: ({ signal }) => A.listStuck(signal), enabled: canWork, retry: false });
  const radar = useQuery({ queryKey: ["staff", "radar", 90], queryFn: ({ signal }) => A.getRadar({ within_days: 90 }, signal), enabled: canRadar, retry: false });
  const digest = useQuery({ queryKey: ["staff", "digest"], queryFn: ({ signal }) => A.getDigest(signal), enabled: canRadar, retry: false });
  const ledger = useQuery({ queryKey: ["staff", "ledger-sum"], queryFn: ({ signal }) => A.getLedgerSummary(signal), enabled: canBilling, retry: false });
  const work = useQuery({ queryKey: ["staff", "workload"], queryFn: ({ signal }) => A.getWorkload(signal), enabled: canWorkload, retry: false });
  const rev = useQuery({ queryKey: ["staff", "revenue"], queryFn: ({ signal }) => A.getRevenue(signal), enabled: canReports, retry: false });
  const audit = useQuery({ queryKey: ["staff", "audit", "recent"], queryFn: ({ signal }) => A.listAudit({ page_size: 6 }, signal), enabled: canAudit, retry: false });
  const inq = useQuery({ queryKey: ["staff", "inquiries"], queryFn: ({ signal }) => A.listInquiries(signal), enabled: canWork, retry: false });

  const all = Object.values(board.data?.board ?? {}).flat();
  const open = all.filter((r) => r.stage < 6).length;
  const breached = all.filter((r) => r.sla_breached).length;
  const needsDocs = all.filter((r) => r.status === "needs-docs").length;
  const groups = radar.data?.groups ?? {};
  const urgent = (groups.expired?.length ?? 0) + (groups.d7?.length ?? 0);
  const name = user ? (locale === "ar" && user.name_ar ? user.name_ar : user.name) : "";
  const months = rev.data?.months ?? [];

  return (
    <div className={s.page}>
      <PageHead title={t("hello", { name: name.split(" ")[0] ?? "" })} sub={t("sub")} actions={canWork ? <Button href="/staff/work-queue" icon="flag" variant="soft">{t("openQueue")}</Button> : undefined} />
      <div className={s.kpis}>
        {canWork ? (
          <>
            <Kpi label={t("kOpen")} value={board.isLoading ? "…" : n(open)} sub={t("kOpenSub", { n: needsDocs })} href="/staff/work-queue" />
            <Kpi label={t("kBreach")} value={board.isLoading ? "…" : n(breached)} tone={breached ? "bad" : "ok"} sub={t("kBreachSub")} href="/staff/work-queue?show=breached" />
            <Kpi label={t("kStuck")} value={stuck.isLoading ? "…" : n(stuck.data?.length ?? 0)} tone={(stuck.data?.length ?? 0) ? "warn" : "ok"} sub={t("kStuckSub")} href="/staff/work-queue?show=stuck" />
            <Kpi label={t("kExpiry")} value={radar.isLoading ? "…" : n(urgent)} tone={urgent ? "bad" : "ok"} sub={t("kExpirySub", { n: radar.data?.count ?? 0 })} href="/staff/expiry-radar" />
          </>
        ) : null}
        {canBilling ? <Kpi label={t("kHeld")} value={ledger.data ? formatMoney(ledger.data.held_minor, locale) : "…"} tone="gold" sub={t("kHeldSub", { n: ledger.data?.no_receipt ?? 0 })} href="/staff/fee-ledger" /> : null}
      </div>

      <div className={s.split}>
        <div className={s.stack}>
          {canRadar ? (
            <Panel title={t("callToday")} id="ov-call" right={<Link className={s.lnk} href="/staff/expiry-radar">{t("openRadar")}</Link>} flush>
              {digest.isLoading ? <div className={s.body}><p className={s.muted}>{t("loading")}</p></div> : (digest.data?.clients ?? []).length === 0 ? (
                <div className={s.body}><p className={s.muted}>{t("callEmpty")}</p></div>
              ) : (
                <ul className={s.list}>
                  {digest.data!.clients.slice(0, 5).map((c) => (
                    <li key={`${c.type}-${c.id}`}>
                      <div className={s.grow}>
                        <b>{c.type === "company" ? <Link className={s.lnk} href={`/staff/companies/${c.id}`}>{c.client}</Link> : c.client}</b>
                        <div className={`${s.small} ${s.muted}`}>{c.items.slice(0, 3).map((i) => `${bi(i.name)} (${i.owner})`).join(", ")}</div>
                      </div>
                      <DaysChip days={Math.min(...c.items.map((i) => i.days_left))} />
                      {c.phone ? <a className={s.lnk} dir="ltr" href={`tel:${c.phone.replace(/\s/g, "")}`}><Icon name="phone" size={14} /> {c.phone}</a> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ) : null}
          {canReports && months.length > 0 ? (
            <Panel title={t("revenue")} id="ov-rev">
              <BarChart ariaLabel={t("revenue")} data={months.map((m) => ({ label: m.month, value: Math.round(m.total_minor / 100) }))} format={(v) => formatMoney(v * 100, locale)} />
            </Panel>
          ) : null}
          {canWorkload ? (
            <Panel title={t("workload")} id="ov-work" flush right={<Link className={s.lnk} href="/staff/team">{t("openTeam")}</Link>}>
              {work.isLoading ? <div className={s.body}><p className={s.muted}>{t("loading")}</p></div> : (
                <ul className={s.list}>
                  {(work.data ?? []).filter((w) => w.role !== "admin" && w.role !== "finance").map((w) => (
                    <li key={w.id}><span className={s.grow}>{bi(w.name)}</span><ScoreBar value={w.utilisation_pct} /><span className={`${s.small} ${s.muted}`}>{t("openN", { n: w.open })}</span>{w.breaches ? <Badge tone="bad">{t("breachN", { n: w.breaches })}</Badge> : null}</li>
                  ))}
                </ul>
              )}
            </Panel>
          ) : null}
        </div>
        <aside className={s.stack}>
          <MyTasks />
          <SetupChecklist />
          {canWork && (inq.data?.results ?? []).length > 0 ? (
            <Panel title={t("inquiries")} id="ov-inq" flush>
              <ul className={s.list}>{inq.data!.results.slice(0, 4).map((i) => (<li key={i.id}><div className={s.grow}><b>{i.name}</b><div className={`${s.small} ${s.muted}`}>{i.message.slice(0, 90)}</div></div><span className={s.small}>{d(i.created_at)}</span></li>))}</ul>
            </Panel>
          ) : null}
          {canAudit && (audit.data?.results ?? []).length > 0 ? (
            <Panel title={t("recent")} id="ov-audit" flush right={<Link className={s.lnk} href="/staff/audit">{t("openAudit")}</Link>}>
              <ul className={s.list}>{audit.data!.results.map((a) => (<li key={a.id}><div className={s.grow}><span className={s.mono}>{a.action}</span><div className={`${s.small} ${s.muted}`}>{a.actor} · {d(a.at)}</div></div></li>))}</ul>
            </Panel>
          ) : null}
          {!canWork ? <Callout tone="info" icon="wallet">{t("financeNote")}</Callout> : null}
        </aside>
      </div>
    </div>
  );
}
