"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/forms/Input";
import { Tabs } from "@/components/ui/Tabs";
import { formatMoney } from "@/lib/format";
import * as A from "./api";
import { NewCompanyButton } from "./NewCompany";
import { ComplianceTrend } from "./ComplianceTrend";
import { NewRequestButton, useNewRequest } from "./NewRequest";
import { CompanySignatures } from "./Signatures";
import { ReminderDialog, RemindNowButton, RenewButton } from "./Radar";
import { SlaChip } from "./WorkQueue";
import { Callout, DaysChip, PageHead, Panel, QueryBoundary, ReqStatus, ScoreBar, ScoreRing, StageDots, Th, css as s, downloadCsv, useCan, useLoc, useNotify, useSort } from "./kit";

const PLANS = ["payg", "business-care", "enterprise"];
type CView = { id: string; name: string; plan: string; officer: string; low: boolean };

export function Companies() {
  const t = useTranslations("staff.companies");
  const tc = useTranslations("staff.common");
  const { bi, n, d, locale } = useLoc();
  const router = useRouter();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canAssign = useCan("assign");
  const [q, setQ] = useState("");
  const [plan, setPlan] = useState("");
  const [officer, setOfficer] = useState("");
  const [low, setLow] = useState(false);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignTo, setAssignTo] = useState("");
  const [views, setViews] = useState<CView[]>([]);
  const [vName, setVName] = useState("");
  const [vOpen, setVOpen] = useState(false);
  useEffect(() => { try { setViews(JSON.parse(localStorage.getItem("pq.staff.companyViews") ?? "[]") as CView[]); } catch { /* ignore */ } }, []);
  const persist = (v: CView[]) => { setViews(v); try { localStorage.setItem("pq.staff.companyViews", JSON.stringify(v)); } catch { /* ignore */ } };

  const query = useQuery({ queryKey: ["staff", "companies", q, plan, officer, low], queryFn: ({ signal }) => A.listCompanies({ q: q.trim() || undefined, plan: plan || undefined, officer: officer || undefined, max_score: low ? 74 : undefined }, signal), placeholderData: (p) => p });
  const team = useQuery({ queryKey: ["staff", "users-lite"], queryFn: () => A.listStaffUsers(), staleTime: 300_000, retry: false, enabled: canAssign });
  const rows = useMemo(() => query.data?.results ?? [], [query.data]);
  const { sorted, sort, toggle } = useSort(rows, {
    name: (r) => bi(r.name), plan: (r) => r.plan, employees: (r) => r.employees, open: (r) => r.open_requests, expiry: (r) => r.next_expiry?.days_left ?? 9999, out: (r) => r.outstanding_minor, score: (r) => r.compliance_score,
  }, { key: "name", dir: 1 });
  const assign = useMutation({
    mutationFn: () => A.bulkAssignCompanies(Number(assignTo), [...sel]),
    onSuccess: () => { ok(t("assigned", { n: sel.size })); setSel(new Set()); setAssignOpen(false); void qc.invalidateQueries({ queryKey: ["staff", "companies"] }); },
    onError: fail,
  });
  const exportCsv = () => downloadCsv("companies.csv", [[t("name"), t("plan"), t("employees"), t("open"), t("nextExpiry"), t("outstanding"), t("officer"), t("score")], ...sorted.map((r) => [bi(r.name), r.plan, r.employees, r.open_requests, r.next_expiry?.date ?? "", r.outstanding_minor / 100, r.officer?.name ?? "", r.compliance_score])]);
  const toggleSel = (id: number) => setSel((c) => { const x = new Set(c); if (x.has(id)) x.delete(id); else x.add(id); return x; });
  const officers = (team.data ?? []).filter((u) => ["officer", "senior_officer", "manager"].includes(u.role));
  const planName = (p: string) => t(`plan_${p.replace(/-/g, "_")}` as "plan_enterprise");

  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={<><NewCompanyButton /><Button variant="soft" icon="download" onClick={exportCsv} disabled={rows.length === 0}>{tc("exportCsv")}</Button></>} />
      <Panel flush>
        <div className={s.toolbar} style={{ paddingTop: 14 }}>
          <div className={s.toolbarGrow}><Input label={t("search")} type="search" icon="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} /></div>
          <Select label={t("plan")} value={plan} onChange={(e) => setPlan(e.target.value)} options={[{ value: "", label: tc("all") }, ...PLANS.map((p) => ({ value: p, label: planName(p) }))]} />
          {canAssign ? <Select label={t("officer")} value={officer} onChange={(e) => setOfficer(e.target.value)} options={[{ value: "", label: tc("all") }, ...officers.map((u) => ({ value: String(u.id), label: bi(u.name) }))]} /> : null}
          <Checkbox label={t("lowScore")} checked={low} onChange={(e) => setLow(e.target.checked)} />
          <Button variant="ghost" onClick={() => setVOpen(true)}>{t("saveView")}</Button>
        </div>
        {views.length ? (
          <div className={s.toolbar}><span className={s.muted}>{t("views")}</span>
            {views.map((v) => (<span key={v.id} className={s.row}><Button size="sm" variant="soft" onClick={() => { setPlan(v.plan); setOfficer(v.officer); setLow(v.low); setQ(""); }}>{v.name}</Button><Button size="sm" variant="ghost" icon="x" aria-label={t("deleteView", { name: v.name })} onClick={() => persist(views.filter((x) => x.id !== v.id))} /></span>))}
          </div>
        ) : null}
        <QueryBoundary q={query} rows={5}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="building" title={t("emptyTitle")} text={t("emptyText")} /></div> : (
            <div className={s.tableWrap} tabIndex={0}>
              <table className={s.tbl}>
                <caption className={s.sr}>{t("title")}</caption>
                <thead><tr>
                  {canAssign ? <th scope="col" className={s.checkboxCol}><Checkbox label={<span className={s.sr}>{t("selectAll")}</span>} checked={sel.size === rows.length} onChange={() => setSel(sel.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)))} /></th> : null}
                  <Th k="name" sort={sort} onSort={toggle}>{t("name")}</Th><Th k="plan" sort={sort} onSort={toggle}>{t("plan")}</Th><Th k="employees" sort={sort} onSort={toggle} end>{t("employees")}</Th><Th k="open" sort={sort} onSort={toggle} end>{t("open")}</Th>
                  <Th k="expiry" sort={sort} onSort={toggle}>{t("nextExpiry")}</Th><Th k="out" sort={sort} onSort={toggle} end>{t("outstanding")}</Th><th scope="col">{t("officer")}</th><Th k="score" sort={sort} onSort={toggle}>{t("score")}</Th>
                </tr></thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={r.id} className={s.click} onClick={() => router.push(`/staff/companies/${r.id}`)}>
                      {canAssign ? <td onClick={(e) => e.stopPropagation()}><Checkbox label={<span className={s.sr}>{bi(r.name)}</span>} checked={sel.has(r.id)} onChange={() => toggleSel(r.id)} /></td> : null}
                      <td><span className={s.who}><Avatar name={bi(r.name)} size="sm" decorative /><Link className={s.lnk} href={`/staff/companies/${r.id}`} onClick={(e) => e.stopPropagation()}>{bi(r.name)}</Link>{r.is_demo ? <Badge tone="gold" dot={false}>{tc("demo")}</Badge> : null}</span></td>
                      <td>{planName(r.plan)}</td><td className={`${s.end} ${s.num}`}>{n(r.employees)}</td><td className={`${s.end} ${s.num}`}>{n(r.open_requests)}</td>
                      <td>{r.next_expiry ? <DaysChip days={r.next_expiry.days_left} /> : <span className={s.muted}>-</span>}</td>
                      <td className={`${s.end} ${s.num}`}>{r.outstanding_minor ? formatMoney(r.outstanding_minor, locale) : "-"}</td>
                      <td>{r.officer?.name ?? <span className={s.muted}>{t("unassigned")}</span>}</td><td><ScoreBar value={r.compliance_score} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className={s.tfoot}><span>{t("count", { n: rows.length })}</span><span>{d(new Date().toISOString())}</span></div>
        </QueryBoundary>
      </Panel>
      {sel.size > 0 ? (
        <div className={s.bulk} role="region" aria-label={t("bulk")}>
          <b>{t("selected", { n: sel.size })}</b>
          <Button size="sm" variant="soft" icon="user" onClick={() => setAssignOpen(true)}>{t("assignOfficer")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>{tc("clear")}</Button>
        </div>
      ) : null}
      <Dialog open={assignOpen} onClose={() => setAssignOpen(false)} title={t("assignOfficer")} footer={<><Button variant="ghost" onClick={() => setAssignOpen(false)}>{tc("cancel")}</Button><Button loading={assign.isPending} disabled={!assignTo} onClick={() => assign.mutate()}>{tc("apply")}</Button></>}>
        <Select label={t("officer")} value={assignTo} onChange={(e) => setAssignTo(e.target.value)} placeholder={tc("choose")} options={officers.map((u) => ({ value: String(u.id), label: bi(u.name) }))} />
      </Dialog>
      <Dialog open={vOpen} onClose={() => setVOpen(false)} title={t("saveView")} footer={<><Button variant="ghost" onClick={() => setVOpen(false)}>{tc("cancel")}</Button><Button disabled={vName.trim().length < 2} onClick={() => { persist([...views, { id: String(Date.now()), name: vName.trim(), plan, officer, low }]); setVName(""); setVOpen(false); ok(t("viewSaved")); }}>{tc("save")}</Button></>}>
        <Input label={t("viewName")} value={vName} onChange={(e) => setVName(e.target.value)} />
      </Dialog>
    </div>
  );
}

export function Company360({ id }: { id: string }) {
  const t = useTranslations("staff.companies");
  const tc = useTranslations("staff.common");
  const { bi, n, d, locale } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canEdit = useCan("assign");
  const [tab, setTab] = useState("overview");
  const [notes, setNotes] = useState<string | null>(null);
  const [rem, setRem] = useState(false);
  const nr = useNewRequest();
  const canSig = useCan("work");
  const q = useQuery({ queryKey: ["staff", "company", id], queryFn: ({ signal }) => A.getCompany(id, signal) });
  const saveNotes = useMutation({ mutationFn: () => A.patchCompany(id, { notes: notes ?? "" }), onSuccess: () => { ok(t("notesSaved")); void qc.invalidateQueries({ queryKey: ["staff", "company", id] }); }, onError: fail });
  if (q.isLoading || q.isError || !q.data) return <div className={s.page}><QueryBoundary q={q} rows={6}><span /></QueryBoundary></div>;
  const c = q.data;
  const name = bi(c.company.name);
  const regs = Object.entries(c.company.registrations ?? {});
  const contact = c.company.contact as { name?: A.Bi; role?: string; phone?: string; email?: string } | null | undefined;
  const radarItems = c.radar ?? [];
  return (
    <div className={s.page}>
      <PageHead crumbs={[{ label: t("title"), href: "/staff/companies" }, { label: name }]} title={<span className={s.who}><Avatar name={name} size="lg" decorative /> {name}</span>}
        sub={t("subDetail", { plan: t(`plan_${c.company.plan.replace(/-/g, "_")}` as "plan_enterprise"), city: String(c.company.city ?? "-"), since: d(String(c.company.since)) })}
        actions={<><NewRequestButton preset={{ company: id }} />{radarItems.length ? <Button variant="soft" icon="whatsapp" onClick={() => setRem(true)}>{t("sendReminder")}</Button> : null}<Button href={`/staff/work-queue?company=${id}`} variant="soft" icon="flag">{t("openQueue")}</Button></>} />
      <div className={s.kpis}>
        <div className={s.kpi}><span className={s.kpiL}>{t("score")}</span><span className={s.row}><ScoreRing value={c.compliance.score} /><span className={s.small}>{c.compliance.score >= 90 ? t("scoreExcellent") : c.compliance.score >= 75 ? t("scoreGood") : t("scoreLow")}</span></span></div>
        <div className={s.kpi}><span className={s.kpiL}>{t("employees")}</span><span className={s.kpiV}>{n(c.employees.length)}</span></div>
        <div className={s.kpi}><span className={s.kpiL}>{t("open")}</span><span className={s.kpiV}>{n(c.requests.filter((r) => r.stage < 6).length)}</span></div>
        <div className={`${s.kpi} ${c.row.outstanding_minor ? s.warn : ""}`}><span className={s.kpiL}>{t("outstanding")}</span><span className={s.kpiV}>{formatMoney(c.row.outstanding_minor, locale)}</span></div>
      </div>
      <Tabs label={t("title")} value={tab} onChange={setTab} idPrefix="c360" tabs={[{ id: "overview", label: t("tOverview") }, { id: "employees", label: t("tEmployees"), count: c.employees.length }, { id: "requests", label: t("tRequests"), count: c.requests.length }, { id: "invoices", label: t("tInvoices"), count: c.invoices.length }, { id: "documents", label: t("tDocuments"), count: radarItems.length }, { id: "team", label: t("tTeam"), count: c.members.length }, ...(canSig ? [{ id: "signatures", label: t("tSignatures") }] : [])]} />
      {tab === "overview" ? (
        <div className={s.grid2}>
          <Panel title={t("fixFirst")} id="c-fix" flush>
            {c.compliance.fix.length === 0 ? <div className={s.body}><p className={s.muted}>{t("nothingToFix")}</p></div> : (
              <ul className={s.list}>{c.compliance.fix.map((f, i) => (<li key={i}><div className={s.grow}><b>{bi(f.document_name)}</b><div className={`${s.small} ${s.muted}`}>{f.owner}</div></div><DaysChip days={f.days_left} />{f.document_id ? <RemindNowButton documentId={f.document_id} /> : null}</li>))}</ul>
            )}
          </Panel>
          <Panel title={t("registrations")} id="c-reg" flush>
            {regs.length === 0 ? <div className={s.body}><p className={s.muted}>{t("noRegs")}</p></div> : (
              <ul className={s.list}>{regs.map(([k, v]) => (<li key={k}><div className={s.grow}><b>{t(`reg_${k}` as "reg_cr")}</b><div className={`${s.small} ${s.muted}`} dir="ltr">{v.number ?? "-"}</div></div>{v.days_left !== null && v.days_left !== undefined ? <DaysChip days={v.days_left} /> : <span className={s.muted}>-</span>}</li>))}</ul>
            )}
          </Panel>
          <Panel title={t("contact")} id="c-contact">
            {contact ? (
              <dl className={s.dl}><dt>{t("contactName")}</dt><dd>{bi(contact.name)}</dd>{contact.role ? (<><dt>{t("role")}</dt><dd>{contact.role}</dd></>) : null}<dt>{t("phone")}</dt><dd dir="ltr">{contact.phone ?? "-"}</dd><dt>{t("email")}</dt><dd dir="ltr">{contact.email ?? "-"}</dd><dt>{t("officer")}</dt><dd>{c.company.assigned_officer?.name ?? t("unassigned")}</dd></dl>
            ) : <p className={s.muted}>{t("noContact")}</p>}
          </Panel>
          <Panel title={t("internalNotes")} id="c-notes">
            <div className={s.form}>
              <Textarea label={t("internalNotes")} hint={t("notesHint")} rows={4} value={notes ?? c.notes ?? ""} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
              {canEdit ? <div className={s.formActions}><Button disabled={notes === null} loading={saveNotes.isPending} onClick={() => saveNotes.mutate()}>{tc("save")}</Button></div> : null}
            </div>
          </Panel>
          <ComplianceTrend companyId={id} />
        </div>
      ) : null}
      {tab === "employees" ? (
        <Panel flush>{c.employees.length === 0 ? <div className={s.body}><EmptyState icon="users" title={t("noEmployees")} /></div> : (
          <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("tEmployees")}</caption>
            <thead><tr><th scope="col">{t("name")}</th><th scope="col">{t("jobTitle")}</th><th scope="col">{t("department")}</th><th scope="col">{t("nationality")}</th><th scope="col">{t("status")}</th><th scope="col">{t("phase")}</th>{nr.allowed ? <th scope="col"><span className={s.sr}>{t("actions")}</span></th> : null}</tr></thead>
            <tbody>{c.employees.map((e) => (<tr key={e.id}><td><span className={s.who}><Avatar name={bi(e.name)} size="sm" decorative />{bi(e.name)}</span></td><td>{e.job_title}</td><td>{e.department}</td><td>{e.nationality}</td><td>{e.status}</td><td>{e.lifecycle_phase}</td>{nr.allowed ? <td className={s.end}><Button size="sm" variant="soft" onClick={() => nr.open({ company: id, service: "rp-renew", employee: e.id })}>{t("renew")}</Button></td> : null}</tr>))}</tbody></table></div>
        )}</Panel>
      ) : null}
      {tab === "requests" ? (
        <Panel flush>{c.requests.length === 0 ? <div className={s.body}><EmptyState icon="file" title={t("noRequests")} /></div> : (
          <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("tRequests")}</caption>
            <thead><tr><th scope="col">{t("ref")}</th><th scope="col">{t("service")}</th><th scope="col">{t("stage")}</th><th scope="col">{t("status")}</th><th scope="col">{t("sla")}</th><th scope="col" className={s.end}>{t("total")}</th></tr></thead>
            <tbody>{c.requests.map((r) => (<tr key={r.ref}><td><Link className={`${s.lnk} ${s.mono}`} href={`/staff/requests/${r.ref}`}>{r.ref}</Link></td><td>{bi(r.bundle?.name ?? r.service?.name)}</td><td><StageDots stage={r.stage} /></td><td><ReqStatus status={r.status} /></td><td><SlaChip r={r} /></td><td className={`${s.end} ${s.num}`}>{formatMoney(r.fees.total_minor, locale)}</td></tr>))}</tbody></table></div>
        )}</Panel>
      ) : null}
      {tab === "invoices" ? (
        <Panel flush>{c.invoices.length === 0 ? <div className={s.body}><EmptyState icon="receipt" title={t("noInvoices")} /></div> : (
          <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("tInvoices")}</caption>
            <thead><tr><th scope="col">{t("invoice")}</th><th scope="col">{t("request")}</th><th scope="col">{t("issued")}</th><th scope="col">{t("status")}</th><th scope="col" className={s.end}>{t("fee")}</th><th scope="col" className={s.end}>{t("gov")}</th><th scope="col" className={s.end}>{t("total")}</th></tr></thead>
            <tbody>{c.invoices.map((i) => (<tr key={i.number}><td className={s.mono}>{i.number}</td><td>{i.request ? <Link className={`${s.lnk} ${s.mono}`} href={`/staff/requests/${i.request}`}>{i.request}</Link> : "-"}</td><td>{d(i.issued_on)}</td><td><Badge tone={i.status === "paid" ? "ok" : i.status === "unpaid" ? "warn" : "neutral"}>{i.status}</Badge></td><td className={`${s.end} ${s.num}`}>{formatMoney(i.fee_minor, locale)}</td><td className={`${s.end} ${s.num}`}>{formatMoney(i.gov_fee_minor, locale)}</td><td className={`${s.end} ${s.num}`}>{formatMoney(i.total_minor, locale)}</td></tr>))}</tbody></table></div>
        )}</Panel>
      ) : null}
      {tab === "documents" ? (
        <Panel flush>{radarItems.length === 0 ? <div className={s.body}><EmptyState icon="check-circle" title={t("noExpiry")} /></div> : (
          <ul className={s.list}>{radarItems.map((r) => (<li key={r.document_id}><div className={s.grow}><b>{bi(r.name)}</b><div className={`${s.small} ${s.muted}`}>{r.owner} · {d(r.expiry_date)}</div></div><DaysChip days={r.days_left} /><RemindNowButton documentId={r.document_id} /><RenewButton item={r} clientId={Number(id)} clientType="company" /></li>))}</ul>
        )}</Panel>
      ) : null}
      {tab === "signatures" ? <CompanySignatures companyId={Number(id)} /> : null}
      {tab === "team" ? (
        <Panel flush><ul className={s.list}>{c.members.map((m) => (<li key={m.id}><span className={s.who}><Avatar name={m.name} size="sm" decorative />{m.name}</span><span className={`${s.grow} ${s.muted} ${s.small}`} dir="ltr">{m.email}</span><Badge tone="neutral" dot={false}>{m.role}</Badge>{m.active ? null : <Badge tone="bad">{t("inactive")}</Badge>}</li>))}</ul></Panel>
      ) : null}
      {c.compliance.score < 75 ? <Callout tone="warn">{t("lowScoreNote")}</Callout> : null}
      {rem && radarItems.length ? <ReminderDialog open onClose={() => setRem(false)} client={name} phone={contact?.phone ?? null} items={radarItems} /> : null}
    </div>
  );
}
