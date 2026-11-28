"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/forms/Input";
import { Icon } from "@/components/ui/icons";
import { Pagination } from "@/components/ui/Pagination";
import type { Tone } from "@/config/constants";
import { formatMoney, majorToMinor } from "@/lib/format";
import * as A from "./api";
import { Bubble, Callout, DocStatus, Kpi, PageHead, Panel, QueryBoundary, ReasonDialog, Seg, css as s, useCan, useLoc, useNotify } from "./kit";

const TYPES = ["new_document", "document_removed", "fee_change", "process_change", "deadline", "service_suspended"] as const;
const SEVERITIES = ["info", "important", "critical"] as const;
const AUDIENCES = ["open_requests", "upcoming_renewals", "past_users"] as const;
const ST_TONE: Record<string, Tone> = { draft: "neutral", published: "ok", withdrawn: "bad", superseded: "info" };
export const GU_TOTALS = ["requested", "uploaded", "under_review", "approved", "rejected", "waived", "overdue"] as const;

function UStatus({ status }: { status: string }) {
  const t = useTranslations("staff.updates");
  return <Badge tone={ST_TONE[status] ?? "neutral"}>{t(`st_${status}` as "st_draft")}</Badge>;
}

export function UpdatesList() {
  const t = useTranslations("staff.updates");
  const tc = useTranslations("staff.common");
  const { bi, d, n } = useLoc();
  const router = useRouter();
  const canManage = useCan("updates");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["staff", "updates", status], queryFn: ({ signal }) => A.listUpdates({ status: status || undefined }, signal) });
  const rows = q.data?.results ?? [];
  const drafts = rows.filter((r) => r.status === "draft").length;
  const research = rows.filter((r) => r.status === "draft" && r.origin === "research").length;
  const pageSize = 15, pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const view = rows.slice((page - 1) * pageSize, page * pageSize);
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={<><Button href="/staff/updates/compliance" variant="soft" icon="check-circle">{t("compliance")}</Button>{canManage ? <Button href="/staff/updates/new" icon="plus">{t("new")}</Button> : null}</>} />
      <div className={s.kpis}>
        <Kpi label={t("kPublished")} value={q.isLoading ? "…" : n(rows.filter((r) => r.status === "published").length)} tone="ok" />
        <Kpi label={t("kDrafts")} value={q.isLoading ? "…" : n(drafts)} sub={t("kDraftsSub", { n: research })} />
      </div>
      {research > 0 ? <Callout tone="info" icon="sparkle">{t("researchNote", { n: research })}</Callout> : null}
      <Panel flush>
        <div className={s.toolbar} style={{ paddingTop: 14 }}>
          <Seg label={t("status")} value={status || "all"} onChange={(v) => { setStatus(v === "all" ? "" : v); setPage(1); }} options={[["all", tc("all")], ["draft", t("st_draft")], ["published", t("st_published")], ["withdrawn", t("st_withdrawn")]]} />
        </div>
        <QueryBoundary q={q} rows={5}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="sparkle" title={t("emptyTitle")} text={t("emptyText")} action={canManage ? <Button href="/staff/updates/new" icon="plus">{t("new")}</Button> : undefined} /></div> : (
            <div className={s.tableWrap} tabIndex={0}>
              <table className={s.tbl}>
                <caption className={s.sr}>{t("title")}</caption>
                <thead><tr><th scope="col">{t("titleCol")}</th><th scope="col">{t("authority")}</th><th scope="col">{t("type")}</th><th scope="col">{t("severity")}</th><th scope="col">{t("effective")}</th><th scope="col">{t("deadline")}</th><th scope="col">{t("status")}</th></tr></thead>
                <tbody>
                  {view.map((u) => (
                    <tr key={u.id} className={s.click} onClick={() => router.push(`/staff/updates/${u.id}`)}>
                      <td><Link className={s.lnk} href={`/staff/updates/${u.id}`} onClick={(e) => e.stopPropagation()}>{bi(u.title)}</Link>{u.origin === "research" ? <> <Badge tone="gold" dot={false}>{t("research")}</Badge></> : null}</td>
                      <td><span className={s.tag}>{u.authority?.code ?? "-"}</span></td><td>{t(`type_${u.type}` as "type_deadline")}</td>
                      <td><Badge tone={u.severity === "critical" ? "bad" : u.severity === "important" ? "warn" : "neutral"}>{t(`sev_${u.severity}` as "sev_info")}</Badge></td>
                      <td>{d(u.effective_date)}</td><td>{d(u.client_deadline)}</td><td><UStatus status={u.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ padding: 12 }}><Pagination page={page} pages={pages} onChange={setPage} total={rows.length} /></div>
        </QueryBoundary>
      </Panel>
    </div>
  );
}

/* ------------------------------ detail ------------------------------ */

export function UpdateDetail({ id }: { id: string }) {
  const t = useTranslations("staff.updates");
  const { bi, d, n, locale } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canManage = useCan("updates");
  const canRemind = useCan("remind");
  const canWaive = useCan("waive");
  const num = Number(id);
  const q = useQuery({ queryKey: ["staff", "update", num], queryFn: ({ signal }) => A.getUpdate(num, signal) });
  const tracker = useQuery({ queryKey: ["staff", "tracker", num], queryFn: ({ signal }) => A.getTracker(num, signal), enabled: q.data?.status === "published", retry: false });
  const svc = useQuery({ queryKey: ["staff", "catalogue-services"], queryFn: ({ signal }) => A.listCatalogueServices(signal), staleTime: 300_000 });
  const docTypes = useQuery({ queryKey: ["doc-types"], queryFn: ({ signal }) => A.listDocumentTypes(signal), staleTime: 3_600_000 });
  const [withdraw, setWithdraw] = useState(false);
  const [del, setDel] = useState(false);
  const [waive, setWaive] = useState<number | null>(null);
  const router = useRouter();
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["staff"] }); };
  const remind = useMutation({ mutationFn: (only: boolean) => A.remindUpdate(num, only), onSuccess: () => { ok(t("reminded")); refresh(); }, onError: fail });
  const u = q.data;
  const sName = (slug: string) => { const x = svc.data?.find((y) => y.id === slug); return x ? bi(x.name) : slug; };
  const dName = (code: string) => { const x = docTypes.data?.find((y) => y.code === code); return x ? bi(x.name) : code; };
  if (q.isLoading || q.isError || !u) return <div className={s.page}><QueryBoundary q={q} rows={5}><span /></QueryBoundary></div>;
  const tr = tracker.data;
  const pct = tr && tr.totals ? (() => { const tot = GU_TOTALS.filter((k) => k !== "overdue").reduce((a, k) => a + (tr.totals[k] ?? 0), 0); return tot ? Math.round((((tr.totals.approved ?? 0) + (tr.totals.waived ?? 0)) / tot) * 100) : null; })() : null;
  return (
    <div className={s.page}>
      <PageHead crumbs={[{ label: t("title"), href: "/staff/updates" }, { label: `#${u.id}` }]} title={bi(u.title)}
        sub={<>{u.authority ? `${u.authority.code} · ${bi(u.authority.name)}` : ""}{u.reference_no ? ` · ${u.reference_no}` : ""}</>}
        actions={<>
          <UStatus status={u.status} />
          {u.status === "draft" && canManage ? <><Button href={`/staff/updates/new?id=${u.id}`} variant="soft" icon="settings">{t("editDraft")}</Button><Button variant="ghost" onClick={() => setDel(true)}>{t("deleteDraft")}</Button></> : null}
          {u.status === "published" && canRemind ? <Button variant="soft" icon="bell" loading={remind.isPending} onClick={() => remind.mutate(false)}>{t("remindAll")}</Button> : null}
          {u.status === "published" && canManage ? <Button variant="danger" onClick={() => setWithdraw(true)}>{t("withdraw")}</Button> : null}
        </>} />
      {u.withdrawn_reason ? <Callout tone="bad">{t("withdrawnBecause", { reason: u.withdrawn_reason })}</Callout> : null}
      {u.status === "draft" && u.needs_verification.length > 0 ? <Callout tone="warn" icon="alert"><b>{t("beforePublish")}</b> {u.needs_verification.join(" ")}</Callout> : null}
      <div className={s.split}>
        <div className={s.stack}>
          <Panel title={t("summary")} id="ud-sum">
            <p style={{ marginTop: 0 }}>{bi(u.body) || <span className={s.muted}>{t("noBody")}</span>}</p>
            <dl className={s.dl}>
              <dt>{t("type")}</dt><dd>{t(`type_${u.type}` as "type_deadline")}</dd><dt>{t("severity")}</dt><dd>{t(`sev_${u.severity}` as "sev_info")}</dd>
              <dt>{t("effective")}</dt><dd>{d(u.effective_date)}</dd><dt>{t("deadline")}</dt><dd>{d(u.client_deadline)}</dd>
              <dt>{t("audience")}</dt><dd>{u.audience.length ? u.audience.map((a) => t(`aud_${a}` as "aud_open_requests")).join(", ") : "-"}</dd>
              <dt>{t("public")}</dt><dd>{u.is_public ? t("yes") : t("no")}</dd>
              {u.source_url ? (<><dt>{t("source")}</dt><dd><a className={s.lnk} href={u.source_url} target="_blank" rel="noopener noreferrer">{u.source_url}</a></dd></>) : null}
              {u.attachment_url ? (<><dt>{t("circular")}</dt><dd><a className={s.lnk} href={u.attachment_url} target="_blank" rel="noopener noreferrer">{t("openCircular")}</a></dd></>) : null}
            </dl>
          </Panel>
          <Panel title={t("changes")} id="ud-ch" flush>
            {u.changes.length === 0 ? <div className={s.body}><p className={s.muted}>{t("noChanges")}</p></div> : (
              <ul className={s.list}>
                {u.changes.map((c) => (
                  <li key={c.service} style={{ alignItems: "flex-start" }}>
                    <div className={s.grow}>
                      <b>{sName(c.service)}</b>{c.version ? <span className={s.muted}> · {t("version", { n: c.version })}</span> : null}
                      <ul className={s.chk} style={{ marginTop: 6 }}>
                        {c.documents.map((x, i) => (<li key={i}><Badge tone={x.action === "add" ? "ok" : "bad"} dot={false}>{t(`act_${x.action}` as "act_add")}</Badge><span>{dName(x.document_type)}{x.required ? "" : ` (${t("optional")})`}</span></li>))}
                        {c.fee_minor != null ? <li><Icon name="wallet" size={14} /> {t("ourFee")}: {formatMoney(c.fee_minor, locale)}</li> : null}
                        {c.gov_fee_estimate_minor != null ? <li><Icon name="receipt" size={14} /> {t("govFee")}: {formatMoney(c.gov_fee_estimate_minor, locale)}</li> : null}
                        {c.days_min != null || c.days_max != null ? <li><Icon name="clock" size={14} /> {t("days")}: {n(c.days_min ?? 0)}-{n(c.days_max ?? 0)}</li> : null}
                        {c.extra_step && bi(c.extra_step) ? <li><Icon name="flag" size={14} /> {bi(c.extra_step)}</li> : null}
                        {c.suspended ? <li><Badge tone="bad">{t("suspended")}</Badge></li> : null}
                      </ul>
                    </div>
                    {c.blocks_progress ? <Badge tone="warn" dot={false}>{t("blocks")}</Badge> : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {u.status === "published" ? (
            <Panel title={t("tracker")} id="ud-tr" flush right={tr ? <span className={s.small}>{pct === null ? t("noRequests") : t("pctDone", { n: pct })}</span> : null}>
              <QueryBoundary q={tracker} rows={3}>
                {tr ? (
                  <>
                    <div className={s.body}><div className={`${s.row} ${s.wrap}`}>{GU_TOTALS.map((k) => (<Badge key={k} tone={k === "overdue" ? ((tr.totals[k] ?? 0) ? "bad" : "neutral") : k === "approved" ? "ok" : "neutral"} dot={false}>{t(`tot_${k}` as "tot_overdue")}: {n(tr.totals[k] ?? 0)}</Badge>))}</div></div>
                    {tr.clients.length === 0 ? <div className={s.body}><p className={s.muted}>{t("noClients")}</p></div> : (
                      <ul className={s.list}>
                        {tr.clients.map((c) => (
                          <li key={`${c.type}-${c.id}`} style={{ alignItems: "flex-start" }}>
                            <div className={s.grow}>
                              <b>{c.type === "company" ? <Link className={s.lnk} href={`/staff/companies/${c.id}`}>{c.name}</Link> : c.name}</b> {c.complete ? <Badge tone="ok">{t("complete")}</Badge> : null}{c.overdue ? <Badge tone="bad">{t("overdueN", { n: c.overdue })}</Badge> : null}
                              <ul className={s.chk} style={{ marginTop: 6 }}>
                                {Object.entries(c.requests).map(([ref, slots]) => slots.map((sl) => (
                                  <li key={sl.id}><Link className={`${s.lnk} ${s.mono}`} href={`/staff/requests/${ref}`}>{ref}</Link><span>{dName(sl.document_type)}</span><DocStatus status={sl.status} />{sl.overdue ? <Badge tone="bad" dot={false}>{t("overdue")}</Badge> : null}
                                    {canWaive && !["approved", "waived"].includes(sl.status) ? <Button size="sm" variant="ghost" onClick={() => setWaive(sl.id)}>{t("waive")}</Button> : null}</li>
                                )))}
                              </ul>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : null}
              </QueryBoundary>
            </Panel>
          ) : null}
        </div>
        <aside className={s.stack}>
          {u.sources.length ? (
            <Panel title={t("sources")} id="ud-src"><ul className={s.chk}>{u.sources.map((x, i) => (<li key={i}><Icon name="link" size={14} /><a className={s.lnk} href={x.url} target="_blank" rel="noopener noreferrer">{x.title ?? x.url}</a></li>))}</ul><p className={`${s.small} ${s.muted}`}>{t("confidence")}: {u.confidence}</p></Panel>
          ) : null}
          {u.status === "draft" && canManage ? <Callout tone="info" icon="arrow">{t("publishFromEditor")} <Link className={s.lnk} href={`/staff/updates/new?id=${u.id}&step=3`}>{t("goPublish")}</Link></Callout> : null}
        </aside>
      </div>
      <ReasonDialog open={withdraw} onClose={() => setWithdraw(false)} title={t("withdraw")} description={t("withdrawHelp")} label={t("withdrawReason")} confirmLabel={t("withdraw")} danger
        onConfirm={async (text) => { try { await A.withdrawUpdate(num, text); ok(t("withdrawn")); refresh(); } catch (e) { fail(e); throw e; } }} />
      <ReasonDialog open={waive !== null} onClose={() => setWaive(null)} title={t("waive")} description={t("waiveHelp")} label={t("waiveReason")} confirmLabel={t("waive")}
        onConfirm={async (text) => { try { await A.waiveDocument(waive!, text); ok(t("waived")); refresh(); } catch (e) { fail(e); throw e; } }} />
      <Dialog open={del} onClose={() => setDel(false)} title={t("deleteDraft")} description={t("deleteHelp")} dismissOnScrim={false}
        footer={<><Button variant="ghost" onClick={() => setDel(false)}>{t("cancel")}</Button><Button variant="danger" onClick={() => { void A.deleteUpdate(num).then(() => { ok(t("deleted")); router.push("/staff/updates"); }).catch(fail); }}>{t("deleteDraft")}</Button></>}>
        <p>{bi(u.title)}</p>
      </Dialog>
    </div>
  );
}

/* ------------------------------ editor ------------------------------ */

interface Draft {
  title: A.Bi; body: A.Bi; authority: string; reference_no: string; source_url: string; update_type: string; severity: string; effective_date: string; client_deadline: string; is_public: boolean;
  audience: string[]; renewal_window_days: number; reopen_open_requests: boolean; changes: A.UpdateChange[];
}
const EMPTY: Draft = { title: { en: "", ar: "" }, body: { en: "", ar: "" }, authority: "", reference_no: "", source_url: "", update_type: "new_document", severity: "important", effective_date: "", client_deadline: "", is_public: false, audience: ["open_requests", "upcoming_renewals"], renewal_window_days: 90, reopen_open_requests: false, changes: [] };
const blankChange = (service: string): A.UpdateChange => ({ service, fee_minor: null, gov_fee_estimate_minor: null, days_min: null, days_max: null, extra_step: { en: "", ar: "" }, blocks_progress: true, suspended: false, documents: [] });

export function UpdateEditor({ id, startStep }: { id?: number; startStep?: number }) {
  const t = useTranslations("staff.updates");
  const tc = useTranslations("staff.common");
  const { bi, n, d, locale } = useLoc();
  const router = useRouter();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const [step, setStep] = useState(startStep && startStep >= 1 && startStep <= 4 ? startStep : 1);
  const [draftId, setDraftId] = useState<number | null>(id ?? null);
  const [f, setF] = useState<Draft>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [addSvc, setAddSvc] = useState("");
  const [confirmPub, setConfirmPub] = useState(false);
  const [lang, setLang] = useState<"en" | "ar">(locale);
  const existing = useQuery({ queryKey: ["staff", "update", id], queryFn: ({ signal }) => A.getUpdate(id!, signal), enabled: !!id });
  const auths = useQuery({ queryKey: ["authorities"], queryFn: ({ signal }) => A.listAuthorities(signal), staleTime: 3_600_000 });
  const svc = useQuery({ queryKey: ["staff", "catalogue-services"], queryFn: ({ signal }) => A.listCatalogueServices(signal), staleTime: 300_000 });
  const docTypes = useQuery({ queryKey: ["doc-types"], queryFn: ({ signal }) => A.listDocumentTypes(signal), staleTime: 3_600_000 });
  useEffect(() => {
    const u = existing.data;
    if (!u) return;
    setF({ title: u.title, body: u.body, authority: u.authority?.code ?? "", reference_no: u.reference_no ?? "", source_url: u.source_url ?? "", update_type: u.type, severity: u.severity, effective_date: u.effective_date ?? "", client_deadline: u.client_deadline ?? "", is_public: u.is_public, audience: u.audience.length ? u.audience : EMPTY.audience, renewal_window_days: u.renewal_window_days, reopen_open_requests: u.reopen_open_requests, changes: u.changes.map((c) => ({ ...c, extra_step: c.extra_step ?? { en: "", ar: "" } })) });
  }, [existing.data]);

  const payload = () => ({
    title: f.title, body: f.body, authority: f.authority, reference_no: f.reference_no, source_url: f.source_url, update_type: f.update_type, severity: f.severity,
    effective_date: f.effective_date || null, client_deadline: f.client_deadline || null, is_public: f.is_public, audience: f.audience, renewal_window_days: f.renewal_window_days, reopen_open_requests: f.reopen_open_requests,
    changes: f.changes.map((c) => ({ ...c, extra_step: c.extra_step && (c.extra_step.en || c.extra_step.ar) ? c.extra_step : null })),
  });
  const validate = (st: number) => {
    const e: Record<string, string> = {};
    if (st >= 1) {
      if (!f.title.en.trim()) e.title_en = t("errTitle");
      if (!f.title.ar.trim()) e.title_ar = t("errTitleAr");
      if (!f.authority) e.authority = t("errAuthority");
      if (!f.effective_date) e.effective_date = t("errEffective");
    }
    if (st >= 2 && f.changes.length === 0) e.changes = t("errChanges");
    if (st >= 2 && f.changes.some((c) => c.documents.some((x) => x.action === "add" && !x.document_type))) e.changes = t("errDocType");
    setErrs(e);
    return Object.keys(e).length === 0;
  };
  const save = useMutation({ mutationFn: () => A.saveUpdate(draftId, payload(), file), onSuccess: (u) => { setDraftId(u.id); void qc.invalidateQueries({ queryKey: ["staff", "updates"] }); }, onError: fail });
  const go = async (to: number) => {
    if (to > step && !validate(step)) return;
    try { await save.mutateAsync(); } catch { return; }
    setStep(to);
  };
  const impact = useQuery({ queryKey: ["staff", "impact", draftId, f.audience.join(","), f.renewal_window_days], queryFn: ({ signal }) => A.getImpact(draftId!, f.audience, f.renewal_window_days, signal), enabled: !!draftId && step >= 3, retry: false });
  const publish = useMutation({
    mutationFn: async () => { await A.saveUpdate(draftId, payload()); return A.publishUpdate(draftId!, { audience: f.audience, window_days: f.renewal_window_days, reopen_open_requests: f.reopen_open_requests }); },
    onSuccess: () => { ok(t("published")); void qc.invalidateQueries({ queryKey: ["staff"] }); router.push(`/staff/updates/${draftId}`); },
    onError: fail,
  });
  const sName = (slug: string) => { const x = svc.data?.find((y) => y.id === slug); return x ? bi(x.name) : slug; };
  const dName = (code: string) => { const x = docTypes.data?.find((y) => y.code === code); return x ? bi(x.name) : code; };
  const setChange = (i: number, p: Partial<A.UpdateChange>) => setF((c) => ({ ...c, changes: c.changes.map((x, k) => (k === i ? { ...x, ...p } : x)) }));
  const setDoc = (i: number, j: number, p: Partial<A.UpdateChange["documents"][number]>) => setChange(i, { documents: f.changes[i]!.documents.map((x, k) => (k === j ? { ...x, ...p } : x)) });
  const addedDocs = f.changes.flatMap((c) => c.documents.filter((x) => x.action === "add").map((x) => dName(x.document_type)));
  const notice = (l: "en" | "ar") => {
    const title = f.title[l] || f.title.en;
    const docs = [...new Set(addedDocs)].join(l === "ar" ? "، " : ", ");
    const dl = f.client_deadline ? d(f.client_deadline) : "";
    if (l === "ar") return `${f.authority ? `${f.authority}: ` : ""}${title}.${docs ? ` المستندات المطلوبة الآن: ${docs}.` : ""}${dl ? ` يرجى الرفع قبل ${dl}.` : ""} افتح رابط الرفع الآمن في الرسالة أو تطبيقك.`;
    return `${f.authority ? `${f.authority}: ` : ""}${title}.${docs ? ` Documents now required: ${docs}.` : ""}${dl ? ` Please upload by ${dl}.` : ""} Use the secure upload link or open your app.`;
  };
  const steps = [t("step1"), t("step2"), t("step3"), t("step4")];
  const sv = svc.data ?? [];
  const imp = impact.data;
  const totalSelected = imp?.counts?.clients_selected ?? 0;
  if (id && existing.isLoading) return <div className={s.page}><QueryBoundary q={existing} rows={5}><span /></QueryBoundary></div>;
  return (
    <div className={s.page}>
      <PageHead crumbs={[{ label: t("title"), href: "/staff/updates" }, { label: id ? t("editDraft") : t("new") }]} title={id ? t("editDraft") : t("new")} sub={t("editorSub")} />
      <ol className={s.steps} aria-label={t("steps")}>
        {steps.map((l, i) => (<li key={l} className={step === i + 1 ? s.now : step > i + 1 ? s.done : undefined} aria-current={step === i + 1 ? "step" : undefined}><b>{step > i + 1 ? <Icon name="check" size={12} /> : n(i + 1)}</b>{l}</li>))}
      </ol>

      {step === 1 ? (
        <Panel title={t("step1")} id="ed-1">
          <div className={s.form}>
            <div className={s.fgrid}>
              <Input label={`${t("titleEn")}`} value={f.title.en} onChange={(e) => setF({ ...f, title: { ...f.title, en: e.target.value } })} error={errs.title_en} required />
              <Input label={`${t("titleAr")}`} dir="rtl" lang="ar" value={f.title.ar} onChange={(e) => setF({ ...f, title: { ...f.title, ar: e.target.value } })} error={errs.title_ar} required />
              <Textarea label={t("bodyEn")} rows={3} value={f.body.en} onChange={(e) => setF({ ...f, body: { ...f.body, en: e.target.value } })} />
              <Textarea label={t("bodyAr")} rows={3} dir="rtl" lang="ar" value={f.body.ar} onChange={(e) => setF({ ...f, body: { ...f.body, ar: e.target.value } })} />
              <Select label={t("authority")} value={f.authority} onChange={(e) => setF({ ...f, authority: e.target.value })} placeholder={tc("choose")} options={(auths.data ?? []).map((a) => ({ value: a.code, label: `${a.code} · ${bi({ en: a.en, ar: a.ar })}` }))} error={errs.authority} required />
              <Input label={t("reference")} dir="ltr" value={f.reference_no} onChange={(e) => setF({ ...f, reference_no: e.target.value })} optional />
              <Select label={t("type")} value={f.update_type} onChange={(e) => setF({ ...f, update_type: e.target.value })} options={TYPES.map((x) => ({ value: x, label: t(`type_${x}`) }))} />
              <Select label={t("severity")} value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })} options={SEVERITIES.map((x) => ({ value: x, label: t(`sev_${x}`) }))} />
              <Input label={t("effective")} type="date" value={f.effective_date} onChange={(e) => setF({ ...f, effective_date: e.target.value })} error={errs.effective_date} required />
              <Input label={t("deadline")} type="date" value={f.client_deadline} onChange={(e) => setF({ ...f, client_deadline: e.target.value })} hint={t("deadlineHint")} optional />
              <Input label={t("sourceLink")} type="url" dir="ltr" className="" value={f.source_url} onChange={(e) => setF({ ...f, source_url: e.target.value })} placeholder="https://" optional />
              {!draftId ? (
                <div><label className={s.small} htmlFor="ed-file"><b>{t("circular")}</b> <span className={s.muted}>({t("optional")})</span></label>
                  <input id="ed-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
              ) : null}
            </div>
            <Checkbox label={t("makePublic")} hint={t("makePublicHint")} checked={f.is_public} onChange={(e) => setF({ ...f, is_public: e.target.checked })} />
          </div>
        </Panel>
      ) : null}

      {step === 2 ? (
        <Panel title={t("step2")} id="ed-2" right={<div className={s.row}>
          <Select label={t("addService")} value={addSvc} onChange={(e) => setAddSvc(e.target.value)} placeholder={tc("choose")} options={sv.filter((x) => x.active && !f.changes.some((c) => c.service === x.id)).map((x) => ({ value: x.id, label: `${bi(x.name)} (${x.authority.code})` }))} />
          <Button icon="plus" disabled={!addSvc} onClick={() => { setF({ ...f, changes: [...f.changes, blankChange(addSvc)] }); setAddSvc(""); }}>{t("add")}</Button></div>}>
          {errs.changes ? <Callout tone="bad">{errs.changes}</Callout> : null}
          {f.changes.length === 0 ? <EmptyState icon="stamp" title={t("noChangesTitle")} text={t("noChangesText")} /> : (
            <div className={s.stack}>
              {f.changes.map((c, i) => (
                <section key={c.service} className={s.panel} aria-label={sName(c.service)}>
                  <header className={s.ph}><h3>{sName(c.service)}</h3><Button size="sm" variant="ghost" icon="x" onClick={() => setF({ ...f, changes: f.changes.filter((_, k) => k !== i) })}>{t("removeService")}</Button></header>
                  <div className={s.body}>
                    <div className={s.form}>
                      <div className={s.fgrid}>
                        <Input label={t("ourFee")} type="number" min={0} step="0.01" value={c.fee_minor == null ? "" : String(c.fee_minor / 100)} onChange={(e) => setChange(i, { fee_minor: e.target.value === "" ? null : majorToMinor(Number(e.target.value)) })} hint={t("blankKeep")} optional />
                        <Input label={t("govFee")} type="number" min={0} step="0.01" value={c.gov_fee_estimate_minor == null ? "" : String(c.gov_fee_estimate_minor / 100)} onChange={(e) => setChange(i, { gov_fee_estimate_minor: e.target.value === "" ? null : majorToMinor(Number(e.target.value)) })} hint={t("blankKeep")} optional />
                        <Input label={t("daysMin")} type="number" min={0} value={c.days_min ?? ""} onChange={(e) => setChange(i, { days_min: e.target.value === "" ? null : Number(e.target.value) })} optional />
                        <Input label={t("daysMax")} type="number" min={0} value={c.days_max ?? ""} onChange={(e) => setChange(i, { days_max: e.target.value === "" ? null : Number(e.target.value) })} optional />
                        <Input label={t("extraStepEn")} value={c.extra_step?.en ?? ""} onChange={(e) => setChange(i, { extra_step: { en: e.target.value, ar: c.extra_step?.ar ?? "" } })} optional />
                        <Input label={t("extraStepAr")} dir="rtl" value={c.extra_step?.ar ?? ""} onChange={(e) => setChange(i, { extra_step: { en: c.extra_step?.en ?? "", ar: e.target.value } })} optional />
                      </div>
                      <div className={`${s.row} ${s.wrap}`}>
                        <Checkbox label={t("blocksProgress")} checked={c.blocks_progress} onChange={(e) => setChange(i, { blocks_progress: e.target.checked })} />
                        <Checkbox label={t("suspendService")} checked={c.suspended} onChange={(e) => setChange(i, { suspended: e.target.checked })} />
                      </div>
                      <h4 style={{ fontSize: 13, margin: 0 }}>{t("docChanges")}</h4>
                      {c.documents.map((x, j) => (
                        <div key={j} className={s.fgrid} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10 }}>
                          <Select label={t("docAction")} value={x.action} onChange={(e) => setDoc(i, j, { action: e.target.value as "add" | "remove" })} options={[{ value: "add", label: t("act_add") }, { value: "remove", label: t("act_remove") }]} />
                          <Select label={t("docType")} value={x.document_type} onChange={(e) => setDoc(i, j, { document_type: e.target.value })} placeholder={tc("choose")} options={(docTypes.data ?? []).map((y) => ({ value: y.code, label: bi(y.name) }))} />
                          {x.action === "add" ? (<>
                            <Input label={t("instrEn")} value={x.instructions.en} onChange={(e) => setDoc(i, j, { instructions: { ...x.instructions, en: e.target.value } })} optional />
                            <Input label={t("instrAr")} dir="rtl" value={x.instructions.ar} onChange={(e) => setDoc(i, j, { instructions: { ...x.instructions, ar: e.target.value } })} optional />
                            <Checkbox label={t("docRequired")} checked={x.required} onChange={(e) => setDoc(i, j, { required: e.target.checked })} />
                          </>) : null}
                          <div className={s.fieldFull}><Button size="sm" variant="ghost" icon="x" onClick={() => setChange(i, { documents: c.documents.filter((_, k) => k !== j) })}>{t("removeDoc")}</Button></div>
                        </div>
                      ))}
                      <div><Button size="sm" variant="soft" icon="plus" onClick={() => setChange(i, { documents: [...c.documents, { document_type: "", action: "add", required: true, instructions: { en: "", ar: "" } }] })}>{t("addDoc")}</Button></div>
                    </div>
                  </div>
                </section>
              ))}
            </div>
          )}
        </Panel>
      ) : null}

      {step === 3 ? (
        <Panel title={t("step3")} id="ed-3">
          <div className={s.form}>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className={s.small}><b>{t("whoToNotify")}</b></legend>
              <div className={`${s.row} ${s.wrap}`}>
                {AUDIENCES.map((a) => (<Checkbox key={a} label={t(`aud_${a}`)} hint={t(`audHint_${a}`)} checked={f.audience.includes(a)} onChange={(e) => setF({ ...f, audience: e.target.checked ? [...f.audience, a] : f.audience.filter((x) => x !== a) })} />))}
              </div>
            </fieldset>
            <div className={s.fgrid}><Input label={t("renewalWindow")} type="number" min={1} max={365} value={f.renewal_window_days} onChange={(e) => setF({ ...f, renewal_window_days: Number(e.target.value) || 90 })} hint={t("renewalWindowHint")} />
              <Checkbox label={t("reopen")} hint={t("reopenHint")} checked={f.reopen_open_requests} onChange={(e) => setF({ ...f, reopen_open_requests: e.target.checked })} /></div>
            <div aria-live="polite">
              {impact.isLoading ? <p className={s.muted}>{t("impactLoading")}</p> : impact.isError ? <Callout tone="bad">{t("impactError")}</Callout> : imp ? (
                <>
                  <div className={s.kpis}>
                    <Kpi label={t("impOpen")} value={n(imp.counts.open_requests ?? 0)} sub={t("impClients", { n: imp.counts.clients_with_open_requests ?? 0 })} />
                    <Kpi label={t("impRenew")} value={n(imp.counts.upcoming_renewals ?? 0)} sub={t("impClients", { n: imp.counts.clients_with_renewals ?? 0 })} />
                    <Kpi label={t("impPast")} value={n(imp.counts.past_users ?? 0)} />
                    <Kpi label={t("impSelected")} value={n(totalSelected)} tone={totalSelected ? "gold" : "warn"} />
                  </div>
                  {imp.clients.length === 0 ? <Callout tone="warn">{t("impNone")}</Callout> : (
                    <ul className={s.list} style={{ marginTop: 10 }}>{imp.clients.map((c) => (<li key={`${c.type}-${c.id}`}><span className={s.grow}><b>{c.name}</b> <span className={s.muted}>({t(`ct_${c.type}` as "ct_company")})</span></span><span className={s.small}>{t("impLine", { r: c.open_requests.length, w: c.renewals.length })}</span></li>))}</ul>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </Panel>
      ) : null}

      {step === 4 ? (
        <Panel title={t("step4")} id="ed-4">
          <div className={s.form}>
            <Seg label={t("previewLang")} value={lang} onChange={setLang} options={[["en", "English"], ["ar", "العربية"]]} />
            <div className={s.grid2}>
              <div><b className={s.small}>WhatsApp / SMS</b><div style={{ marginTop: 6 }} dir={lang === "ar" ? "rtl" : "ltr"}><Bubble channel="whatsapp" text={notice(lang)} /></div></div>
              <div><b className={s.small}>{t("emailWord")}</b><div style={{ marginTop: 6 }} dir={lang === "ar" ? "rtl" : "ltr"}><Bubble channel="email" text={`${f.title[lang] || f.title.en}\n\n${f.body[lang] || f.body.en}\n\n${notice(lang)}`} /></div></div>
            </div>
            <dl className={s.dl}>
              <dt>{t("authority")}</dt><dd>{f.authority}</dd><dt>{t("effective")}</dt><dd>{d(f.effective_date)}</dd><dt>{t("deadline")}</dt><dd>{d(f.client_deadline)}</dd>
              <dt>{t("changes")}</dt><dd>{f.changes.map((c) => sName(c.service)).join(", ")}</dd>
              <dt>{t("audience")}</dt><dd>{f.audience.map((a) => t(`aud_${a}`)).join(", ") || "-"}</dd><dt>{t("impSelected")}</dt><dd>{n(totalSelected)}</dd>
            </dl>
            <Callout tone="warn" icon="alert">{t("publishWarning")}</Callout>
          </div>
        </Panel>
      ) : null}

      <div className={s.formActions}>
        {step > 1 ? <Button variant="ghost" onClick={() => setStep(step - 1)}>{tc("back")}</Button> : <Button variant="ghost" href="/staff/updates">{tc("cancel")}</Button>}
        {step < 4 ? <Button variant="soft" loading={save.isPending} onClick={() => { if (validate(step)) void save.mutateAsync().then(() => ok(t("draftSaved"))).catch(() => undefined); }}>{t("saveDraft")}</Button> : null}
        {step < 4 ? <Button iconEnd="arrow" loading={save.isPending} onClick={() => void go(step + 1)}>{tc("next")}</Button> : <Button icon="check" disabled={!draftId || f.audience.length === 0} onClick={() => setConfirmPub(true)}>{t("publish")}</Button>}
      </div>
      <Dialog open={confirmPub} onClose={() => setConfirmPub(false)} title={t("publishConfirmTitle")} description={t("publishConfirmText", { n: totalSelected })} dismissOnScrim={false}
        footer={<><Button variant="ghost" onClick={() => setConfirmPub(false)}>{tc("cancel")}</Button><Button loading={publish.isPending} onClick={() => publish.mutate()}>{t("publishNow")}</Button></>}>
        <p>{bi(f.title)}</p>
      </Dialog>
    </div>
  );
}

/* ---------------------------- compliance tracker ---------------------------- */

export function UpdatesCompliance() {
  const t = useTranslations("staff.updates");
  const { bi, n } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const canRemind = useCan("remind");
  const canWaive = useCan("waive");
  const list = useQuery({ queryKey: ["staff", "updates", "published"], queryFn: ({ signal }) => A.listUpdates({ status: "published" }, signal) });
  const published = useMemo(() => list.data?.results ?? [], [list.data]);
  const trackers = useQueries({ queries: published.map((u) => ({ queryKey: ["staff", "tracker", u.id], queryFn: ({ signal }: { signal: AbortSignal }) => A.getTracker(u.id, signal), retry: false })) });
  const [waive, setWaive] = useState<number | null>(null);
  const remind = useMutation({ mutationFn: ({ id, only }: { id: number; only: boolean }) => A.remindUpdate(id, only), onSuccess: () => { ok(t("reminded")); void qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: fail });
  const rows = published.map((u, i) => ({ u, tr: trackers[i]?.data }));
  const overdue = rows.reduce((a, r) => a + (r.tr?.totals.overdue ?? 0), 0);
  return (
    <div className={s.page}>
      <PageHead crumbs={[{ label: t("title"), href: "/staff/updates" }, { label: t("compliance") }]} title={t("compliance")} sub={t("complianceSub")} />
      <div className={s.kpis}><Kpi label={t("kPublished")} value={list.isLoading ? "…" : n(published.length)} /><Kpi label={t("kOverdue")} value={n(overdue)} tone={overdue ? "bad" : "ok"} /></div>
      <QueryBoundary q={list} rows={4}>
        {published.length === 0 ? <EmptyState icon="check-circle" title={t("noPublishedTitle")} text={t("noPublishedText")} /> : (
          <div className={s.stack}>
            {rows.map(({ u, tr }) => {
              const tot = tr ? GU_TOTALS.filter((k) => k !== "overdue").reduce((a, k) => a + (tr.totals[k] ?? 0), 0) : 0;
              const done = tr ? (tr.totals.approved ?? 0) + (tr.totals.waived ?? 0) : 0;
              return (
                <Panel key={u.id} title={<Link className={s.lnk} href={`/staff/updates/${u.id}`}>{bi(u.title)}</Link>} id={`cp-${u.id}`}
                  right={<>{canRemind ? <Button size="sm" variant="soft" icon="bell" loading={remind.isPending && remind.variables?.id === u.id} onClick={() => remind.mutate({ id: u.id, only: true })}>{t("remindOverdue")}</Button> : null}</>}>
                  {!tr ? <p className={s.muted}>{t("trackerUnavailable")}</p> : (
                    <>
                      <span className={`${s.bar} ${tr.totals.overdue ? s.bad : s.ok}`} role="progressbar" aria-valuenow={tot ? Math.round((done / tot) * 100) : 0} aria-valuemin={0} aria-valuemax={100} aria-label={bi(u.title)}><i style={{ width: `${tot ? (done / tot) * 100 : 0}%` }} /></span>
                      <p className={s.small}>{tot ? t("pctDone", { n: Math.round((done / tot) * 100) }) : t("noRequests")} · {t("clientsDone", { done: n(tr.clients_complete), total: n(tr.clients_total) })} · {t("deadlineIs", { date: tr.deadline ?? "-" })}</p>
                      <ul className={s.list}>
                        {tr.clients.map((c) => (
                          <li key={`${c.type}-${c.id}`}><b className={s.grow}>{c.name}</b>{c.overdue ? <Badge tone="bad">{t("overdueN", { n: c.overdue })}</Badge> : null}<Badge tone={c.complete ? "ok" : "info"}>{c.complete ? t("complete") : t("inProgress")}</Badge>
                            {canWaive ? Object.values(c.requests).flat().filter((x) => !["approved", "waived"].includes(x.status)).slice(0, 1).map((x) => <Button key={x.id} size="sm" variant="ghost" onClick={() => setWaive(x.id)}>{t("waive")}</Button>) : null}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </Panel>
              );
            })}
          </div>
        )}
      </QueryBoundary>
      <ReasonDialog open={waive !== null} onClose={() => setWaive(null)} title={t("waive")} description={t("waiveHelp")} label={t("waiveReason")} confirmLabel={t("waive")}
        onConfirm={async (text) => { try { await A.waiveDocument(waive!, text); ok(t("waived")); void qc.invalidateQueries({ queryKey: ["staff"] }); } catch (e) { fail(e); throw e; } }} />
    </div>
  );
}
