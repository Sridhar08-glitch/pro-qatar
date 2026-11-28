"use client";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, Drawer } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/forms/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Tabs } from "@/components/ui/Tabs";
import type { Tone } from "@/config/constants";
import { formatMoney, majorToMinor } from "@/lib/format";
import * as A from "./api";
import { Campaigns, StageInsights } from "./Lifecycle";
import { Callout, Kpi, PageHead, Panel, QueryBoundary, Seg, Th, css as s, useCan, useLoc, useNotify, useSort } from "./kit";

const CONF_TONE: Record<string, Tone> = { high: "ok", medium: "info", low: "warn", unverified: "bad" };
export function ConfChip({ c }: { c?: string }) {
  const t = useTranslations("staff.services");
  if (!c) return null;
  return <Badge tone={CONF_TONE[c] ?? "neutral"}>{t(`conf_${c}` as "conf_high")}</Badge>;
}
function GovFee({ f }: { f: A.CatService["gov_fee"] }) {
  const t = useTranslations("staff.services");
  const { locale } = useLoc();
  if (f.status === "to_confirm" || f.estimate_minor === null) return <Badge tone="warn" dot={false}>{t("toConfirm")}</Badge>;
  return <span className={s.row}><span className={s.num}>{formatMoney(f.estimate_minor, locale)}</span><Badge tone={f.status === "verified" ? "ok" : "info"} dot={false}>{f.status === "verified" ? t("verified") : t("indicative")}</Badge></span>;
}

export function ServicesAdmin() {
  const t = useTranslations("staff.services");
  const sp = useSearchParams();
  const initial = sp.get("tab");
  const [tab, setTab] = useState(["pricing", "verify", "lifecycle", "modules"].includes(initial ?? "") ? (initial as string) : "pricing");
  const canVerify = useCan("verify");
  const stats = useQuery({ queryKey: ["staff", "verify-stats"], queryFn: ({ signal }) => A.getVerifyStats(signal), enabled: canVerify, retry: false });
  const tabs = [{ id: "pricing", label: t("tPricing") }, ...(canVerify ? [{ id: "verify", label: t("tVerify"), count: stats.data ? (stats.data.by_confidence.unverified ?? 0) + (stats.data.by_confidence.low ?? 0) : undefined }] : []), { id: "lifecycle", label: t("tLifecycle") }, { id: "modules", label: t("tModules") }];
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} />
      <Tabs label={t("title")} value={tab} onChange={setTab} tabs={tabs} />
      {tab === "pricing" ? <Pricing /> : null}
      {tab === "verify" && canVerify ? <Verification /> : null}
      {tab === "lifecycle" ? <Lifecycle /> : null}
      {tab === "modules" ? <Modules /> : null}
    </div>
  );
}

function Pricing() {
  const t = useTranslations("staff.services");
  const tc = useTranslations("staff.common");
  const { bi, n, locale } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canEdit = useCan("catalogue");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [auth, setAuth] = useState("");
  const [show, setShow] = useState("all");
  const [page, setPage] = useState(1);
  const [fee, setFee] = useState<A.CatService | null>(null);
  const [feeVal, setFeeVal] = useState("");
  const spPricing = useSearchParams();
  const [open, setOpen] = useState<string | null>(spPricing.get("service"));
  const svc = useQuery({ queryKey: ["staff", "catalogue-services"], queryFn: ({ signal }) => A.listCatalogueServices(signal) });
  const cats = useQuery({ queryKey: ["catalogue", "categories"], queryFn: ({ signal }) => A.getCategories(signal), staleTime: 3_600_000 });
  const all = useMemo(() => svc.data ?? [], [svc.data]);
  const authorities = [...new Set(all.map((x) => x.authority.code))].sort();
  const filtered = all.filter((x) => (!cat || x.category === cat) && (!auth || x.authority.code === auth) && (!q || `${x.id} ${x.name.en} ${x.name.ar}`.toLowerCase().includes(q.toLowerCase()))
    && (show === "all" || (show === "unset" && x.our_fee.status === "unset") || (show === "toconfirm" && x.gov_fee.status === "to_confirm") || (show === "unverified" && x.verification?.confidence === "unverified")));
  const { sorted, sort, toggle } = useSort(filtered, { name: (x) => bi(x.name), auth: (x) => x.authority.code, our: (x) => x.our_fee.amount_minor ?? -1, gov: (x) => x.gov_fee.estimate_minor ?? -1 }, { key: "name", dir: 1 });
  const pageSize = 25, pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const rows = sorted.slice((page - 1) * pageSize, page * pageSize);
  const unset = all.filter((x) => x.active && x.our_fee.status === "unset").length;
  const toConfirm = all.filter((x) => x.active && x.gov_fee.status === "to_confirm").length;
  const setFeeM = useMutation({
    mutationFn: () => A.putOurFee(fee!.id, feeVal.trim() === "" ? null : majorToMinor(Number(feeVal))),
    onSuccess: () => { ok(t("feeSaved")); setFee(null); void qc.invalidateQueries({ queryKey: ["staff"] }); void qc.invalidateQueries({ queryKey: ["catalogue"] }); },
    onError: fail,
  });
  const toggleActive = useMutation({ mutationFn: (x: A.CatService) => A.patchService(x.id, { active: !x.active }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["staff", "catalogue-services"] }); }, onError: fail });
  return (
    <>
      <div className={s.kpis}>
        <Kpi label={t("kServices")} value={svc.isLoading ? "…" : n(all.filter((x) => x.active).length)} sub={t("kServicesSub", { n: all.length })} />
        <Kpi label={t("kUnset")} value={svc.isLoading ? "…" : n(unset)} tone={unset ? "warn" : "ok"} sub={t("kUnsetSub")} />
        <Kpi label={t("kToConfirm")} value={svc.isLoading ? "…" : n(toConfirm)} tone={toConfirm ? "warn" : "ok"} sub={t("kToConfirmSub")} />
      </div>
      {unset > 0 ? <Callout tone="warn">{t("unsetNote")}</Callout> : null}
      <Panel flush>
        <div className={s.toolbar} style={{ paddingTop: 14 }}>
          <div className={s.toolbarGrow}><Input label={t("search")} type="search" icon="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <Select label={t("category")} value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} options={[{ value: "", label: tc("all") }, ...(cats.data ?? []).map((c) => ({ value: c.id, label: bi(c.name) }))]} />
          <Select label={t("authority")} value={auth} onChange={(e) => { setAuth(e.target.value); setPage(1); }} options={[{ value: "", label: tc("all") }, ...authorities.map((a) => ({ value: a, label: a }))]} />
          <Seg label={t("show")} value={show} onChange={(v) => { setShow(v); setPage(1); }} options={[["all", tc("all")], ["unset", t("fUnset")], ["toconfirm", t("fToConfirm")], ["unverified", t("fUnverified")]]} />
        </div>
        <QueryBoundary q={svc} rows={6}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="stamp" title={t("emptyTitle")} /></div> : (
            <div className={s.tableWrap} tabIndex={0}>
              <table className={s.tbl}>
                <caption className={s.sr}>{t("title")}</caption>
                <thead><tr><Th k="name" sort={sort} onSort={toggle}>{t("service")}</Th><Th k="auth" sort={sort} onSort={toggle}>{t("authority")}</Th><Th k="gov" sort={sort} onSort={toggle}>{t("govFee")}</Th><Th k="our" sort={sort} onSort={toggle}>{t("ourFee")}</Th><th scope="col">{t("days")}</th><th scope="col">{t("confidence")}</th><th scope="col">{t("active")}</th></tr></thead>
                <tbody>
                  {rows.map((x) => (
                    <tr key={x.id}>
                      <td><button type="button" className={s.lnk} onClick={() => setOpen(x.id)}>{bi(x.name)}</button><div className={`${s.small} ${s.muted} ${s.mono}`}>{x.id}</div></td>
                      <td><span className={s.tag}>{x.authority.code}</span></td>
                      <td><GovFee f={x.gov_fee} /></td>
                      <td>
                        {x.our_fee.amount_minor === null ? <Badge tone="neutral" dot={false}>{t("notSet")}</Badge> : <span className={s.num}>{formatMoney(x.our_fee.amount_minor, locale)}</span>}
                        {x.our_fee.status === "demo" ? <> <Badge tone="gold" dot={false}>{tc("demo")}</Badge></> : null}
                        {canEdit ? <> <Button size="sm" variant="ghost" onClick={() => { setFee(x); setFeeVal(x.our_fee.amount_minor === null ? "" : String(x.our_fee.amount_minor / 100)); }} aria-label={t("editFeeFor", { name: bi(x.name) })}>{t("edit")}</Button></> : null}
                      </td>
                      <td className={s.num}>{x.days.min === null ? <span className={s.muted}>{t("toConfirm")}</span> : x.days.min === x.days.max ? n(x.days.max ?? 0) : `${n(x.days.min)}-${n(x.days.max ?? 0)}`}</td>
                      <td><ConfChip c={x.verification?.confidence} />{x.verification?.stale ? <Badge tone="warn" dot={false}>{t("stale")}</Badge> : null}</td>
                      <td><Checkbox label={<span className={s.sr}>{t("active")}</span>} checked={x.active} disabled={!canEdit} onChange={() => toggleActive.mutate(x)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ padding: 12 }}><Pagination page={page} pages={pages} onChange={setPage} total={sorted.length} /></div>
        </QueryBoundary>
      </Panel>
      <Dialog open={!!fee} onClose={() => setFee(null)} title={t("ourFeeTitle", { name: fee ? bi(fee.name) : "" })} description={t("ourFeeHelp")}
        footer={<><Button variant="ghost" onClick={() => setFee(null)}>{tc("cancel")}</Button><Button loading={setFeeM.isPending} onClick={() => setFeeM.mutate()}>{tc("save")}</Button></>}>
        <Input label={t("ourFeeLabel")} type="number" min={0} step="0.01" inputMode="decimal" value={feeVal} onChange={(e) => setFeeVal(e.target.value)} hint={t("ourFeeHint")} />
      </Dialog>
      {open ? <ServiceDrawer slug={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function ServiceDrawer({ slug, onClose }: { slug: string; onClose: () => void }) {
  const t = useTranslations("staff.services");
  const tc = useTranslations("staff.common");
  const { bi, d, locale } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const canEdit = useCan("catalogue");
  const canVerify = useCan("verify");
  const q = useQuery({ queryKey: ["staff", "service", slug], queryFn: ({ signal }) => A.getCatalogueService(slug, signal) });
  const [ver, setVer] = useState(false);
  const [v, setV] = useState({ effective_from: "", fee_minor: "", days_min: "", days_max: "", notes: "" });
  const [fix, setFix] = useState<{ type: "fee" | "document"; id: number; label: string } | null>(null);
  const [name, setName] = useState<{ en: string; ar: string } | null>(null);
  const x = q.data;
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["staff"] }); void qc.invalidateQueries({ queryKey: ["catalogue"] }); };
  const newVer = useMutation({
    mutationFn: () => A.createVersion(slug, { effective_from: v.effective_from || undefined, fee_minor: v.fee_minor ? majorToMinor(Number(v.fee_minor)) : undefined, days_min: v.days_min ? Number(v.days_min) : undefined, days_max: v.days_max ? Number(v.days_max) : undefined, notes: v.notes }),
    onSuccess: () => { ok(t("versionCreated")); setVer(false); refresh(); }, onError: fail,
  });
  const saveName = useMutation({ mutationFn: () => A.patchService(slug, { name: name }), onSuccess: () => { ok(t("nameSaved")); setName(null); refresh(); }, onError: fail });
  return (
    <Drawer open onClose={onClose} title={x ? bi(x.name) : slug}>
      {q.isLoading ? <p className={s.muted}>{tc("loading")}</p> : null}
      {x ? (
        <div className={s.form}>
          <dl className={s.dl}>
            <dt>{t("authority")}</dt><dd>{x.authority.code} · {bi({ en: x.authority.en, ar: x.authority.ar })}</dd>
            <dt>{t("govFee")}</dt><dd><GovFee f={x.gov_fee} /></dd>
            <dt>{t("ourFee")}</dt><dd>{x.our_fee.amount_minor === null ? t("notSet") : formatMoney(x.our_fee.amount_minor, locale)}</dd>
            <dt>{t("version")}</dt><dd>{x.version}</dd>
            <dt>{t("confidence")}</dt><dd><ConfChip c={x.verification?.confidence} /> {x.verification?.last_verified_at ? t("lastVerified", { date: d(x.verification.last_verified_at), by: x.verification.verified_by ?? "" }) : t("neverVerified")}</dd>
          </dl>
          {x.verification?.needs_verification?.length ? <Callout tone="warn">{x.verification.needs_verification.join(" ")}</Callout> : null}
          {canEdit ? (
            <div className={s.row + " " + s.wrap}>
              {name ? (
                <><Input label="English" value={name.en} onChange={(e) => setName({ ...name, en: e.target.value })} /><Input label="العربية" dir="rtl" value={name.ar} onChange={(e) => setName({ ...name, ar: e.target.value })} /><Button loading={saveName.isPending} onClick={() => saveName.mutate()}>{tc("save")}</Button></>
              ) : <Button variant="soft" onClick={() => setName({ en: x.name.en, ar: x.name.ar })}>{t("editNames")}</Button>}
              <Button variant="soft" icon="plus" onClick={() => setVer(true)}>{t("newVersion")}</Button>
            </div>
          ) : null}
          <h3 style={{ fontSize: 14 }}>{t("govFees")}</h3>
          {(x.government_fees ?? []).length === 0 ? <p className={s.muted}>{t("noFees")}</p> : (
            <ul className={s.list}>
              {x.government_fees!.map((f) => (
                <li key={f.id}>
                  <div className={s.grow}><b>{bi(f.label)}</b> <span className={s.muted}>{f.unit}</span>
                    <div className={`${s.small} ${s.muted}`}>{f.to_be_confirmed || f.amount_minor === null ? t("toConfirm") : formatMoney(f.amount_minor, locale)}{f.source?.url ? <> · <a className={s.lnk} href={f.source.url} target="_blank" rel="noopener noreferrer">{f.source.title ?? t("source")}</a></> : <> · {t("noSource")}</>}</div></div>
                  <ConfChip c={f.confidence} />
                  {canVerify ? <Button size="sm" variant="soft" onClick={() => setFix({ type: "fee", id: f.id, label: bi(f.label) })}>{t("review")}</Button> : null}
                </li>
              ))}
            </ul>
          )}
          <h3 style={{ fontSize: 14 }}>{t("documents")}</h3>
          <ul className={s.list}>
            {(x.documents ?? []).map((dc) => (
              <li key={dc.id}>
                <div className={s.grow}><b>{bi(dc.name)}</b> {dc.required ? null : <span className={s.muted}>({t("optional")})</span>}{dc.source?.url ? <div className={s.small}><a className={s.lnk} href={dc.source.url} target="_blank" rel="noopener noreferrer">{dc.source.title ?? t("source")}</a></div> : null}</div>
                <ConfChip c={dc.confidence} />
                {canVerify ? <Button size="sm" variant="soft" onClick={() => setFix({ type: "document", id: dc.id, label: bi(dc.name) })}>{t("review")}</Button> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Dialog open={ver} onClose={() => setVer(false)} title={t("newVersion")} description={t("newVersionHelp")}
        footer={<><Button variant="ghost" onClick={() => setVer(false)}>{tc("cancel")}</Button><Button loading={newVer.isPending} onClick={() => newVer.mutate()}>{t("create")}</Button></>}>
        <div className={s.form}>
          <Input label={t("effectiveFrom")} type="date" value={v.effective_from} onChange={(e) => setV({ ...v, effective_from: e.target.value })} optional />
          <div className={s.fgrid}>
            <Input label={t("ourFeeLabel")} type="number" min={0} step="0.01" value={v.fee_minor} onChange={(e) => setV({ ...v, fee_minor: e.target.value })} optional />
            <span />
            <Input label={t("daysMin")} type="number" min={0} value={v.days_min} onChange={(e) => setV({ ...v, days_min: e.target.value })} optional />
            <Input label={t("daysMax")} type="number" min={0} value={v.days_max} onChange={(e) => setV({ ...v, days_max: e.target.value })} optional />
          </div>
          <Textarea label={t("changeNote")} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} rows={2} optional />
        </div>
      </Dialog>
      {fix ? <VerifyDialog item={{ type: fix.type, id: fix.id, label: fix.label }} onClose={() => setFix(null)} onDone={refresh} /> : null}
    </Drawer>
  );
}

/** Confirm (needs nothing but a source or note is recommended) or correct (needs a source link or a note) one fact. Audited by the API. */
function VerifyDialog({ item, onClose, onDone, amountMinor }: { item: { type: "fee" | "document" | "service" | string; id: number; label: string }; onClose: () => void; onDone: () => void; amountMinor?: number | null }) {
  const t = useTranslations("staff.services");
  const tc = useTranslations("staff.common");
  const { ok, fail } = useNotify();
  const [mode, setMode] = useState<"confirm" | "correct">("confirm");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState(amountMinor === null || amountMinor === undefined ? "" : String(amountMinor / 100));
  const [label, setLabel] = useState("");
  const m = useMutation({
    mutationFn: () => mode === "confirm"
      ? A.verifyConfirm({ type: item.type, id: item.id, source_url: url || undefined, note: note || undefined })
      : A.verifyCorrect({ type: item.type, id: item.id, ...(item.type === "fee" ? { amount_minor: amount === "" ? null : majorToMinor(Number(amount)) } : {}), ...(label ? { label_en: label } : {}), source_url: url || undefined, note: note || undefined }),
    onSuccess: () => { ok(mode === "confirm" ? t("confirmed") : t("corrected")); onDone(); onClose(); },
    onError: fail,
  });
  const needs = mode === "correct" && !url.trim() && !note.trim();
  return (
    <Dialog open onClose={onClose} title={t("verifyTitle", { name: item.label })} description={t("verifyHelp")}
      footer={<><Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button loading={m.isPending} disabled={needs} onClick={() => m.mutate()}>{mode === "confirm" ? t("confirm") : t("correct")}</Button></>}>
      <div className={s.form}>
        <Seg label={t("action")} value={mode} onChange={setMode} options={[["confirm", t("confirm")], ["correct", t("correct")]]} />
        {mode === "correct" && item.type === "fee" ? <Input label={t("amountQar")} type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} hint={t("amountHint")} /> : null}
        {mode === "correct" && item.type !== "fee" ? <Input label={t("labelEn")} value={label} onChange={(e) => setLabel(e.target.value)} optional /> : null}
        <Input label={t("sourceLink")} type="url" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" optional={mode === "confirm"} required={false} />
        <Textarea label={t("note")} value={note} onChange={(e) => setNote(e.target.value)} rows={2} optional={mode === "confirm"} hint={mode === "correct" ? t("correctNeeds") : undefined} />
      </div>
    </Dialog>
  );
}

function Verification() {
  const t = useTranslations("staff.services");
  const tc = useTranslations("staff.common");
  const { bi, n, d } = useLoc();
  const qc = useQueryClient();
  const [type, setType] = useState("");
  const [conf, setConf] = useState("");
  const [stale, setStale] = useState(false);
  const [incl, setIncl] = useState(false);
  const [page, setPage] = useState(1);
  const [item, setItem] = useState<A.VerifyItem | null>(null);
  const stats = useQuery({ queryKey: ["staff", "verify-stats"], queryFn: ({ signal }) => A.getVerifyStats(signal) });
  const queue = useQuery({ queryKey: ["staff", "verify-queue", type, conf, stale, incl, page], queryFn: ({ signal }) => A.getVerifyQueue({ type: type || undefined, confidence: conf || undefined, stale, include_verified: incl, page }, signal), placeholderData: (p) => p });
  const st = stats.data;
  const total = (k: "fees" | "documents" | "services") => (st ? `${n(st[k].verified)}/${n(st[k].total)}` : "…");
  const rows = queue.data?.results ?? [];
  const pages = Math.max(1, Math.ceil((queue.data?.count ?? 0) / 25));
  return (
    <>
      <div className={s.kpis}>
        <Kpi label={t("vFees")} value={total("fees")} sub={t("vVerified")} tone={st && st.fees.verified === st.fees.total ? "ok" : "warn"} />
        <Kpi label={t("vDocs")} value={total("documents")} sub={t("vVerified")} />
        <Kpi label={t("vServices")} value={total("services")} sub={t("vVerified")} />
        <Kpi label={t("vStale")} value={st ? n(st.fees.stale + st.documents.stale + st.services.stale) : "…"} tone={st && st.fees.stale + st.documents.stale ? "bad" : "ok"} sub={t("vStaleSub", { days: st?.stale_after_days ?? 90 })} />
      </div>
      <Panel flush title={t("tVerify")} id="vq-title">
        <div className={s.toolbar}>
          <Seg label={t("kind")} value={type || "all"} onChange={(v) => { setType(v === "all" ? "" : v); setPage(1); }} options={[["all", tc("all")], ["fee", t("kFee")], ["document", t("kDoc")], ["service", t("kService")]]} />
          <Select label={t("confidence")} value={conf} onChange={(e) => { setConf(e.target.value); setPage(1); }} options={[{ value: "", label: tc("all") }, ...["unverified", "low", "medium", "high"].map((c) => ({ value: c, label: t(`conf_${c}` as "conf_high") }))]} />
          <Checkbox label={t("onlyStale")} checked={stale} onChange={(e) => { setStale(e.target.checked); setPage(1); }} />
          <Checkbox label={t("includeVerified")} checked={incl} onChange={(e) => { setIncl(e.target.checked); setPage(1); }} />
        </div>
        <QueryBoundary q={queue} rows={5}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="check-circle" title={t("vEmpty")} text={t("vEmptyText")} /></div> : (
            <ul className={s.list} data-testid="verify-queue">
              {rows.map((r) => (
                <li key={`${r.type}-${r.id}`}>
                  <div className={s.grow}>
                    <b>{r.label || bi(r.service_name)}</b>
                    <div className={`${s.small} ${s.muted}`}>{bi(r.service_name)} · {r.authority} · {t(`k_${r.type}` as "k_fee")}
                      {r.last_verified_at ? ` · ${t("lastVerifiedShort", { date: d(r.last_verified_at) })}` : ` · ${t("neverVerified")}`}</div>
                    {r.needs_verification.length ? <div className={`${s.small} ${s.stuck}`}>{r.needs_verification[0]}</div> : null}
                    <div className={s.small}>{r.sources.length ? r.sources.slice(0, 3).map((x, i) => (<span key={i}><a className={s.lnk} href={x.url} target="_blank" rel="noopener noreferrer">{x.title ?? t("source")}</a>{i < Math.min(2, r.sources.length - 1) ? " · " : ""}</span>)) : <span className={s.muted}>{t("noSource")}</span>}</div>
                  </div>
                  <ConfChip c={r.confidence} />{r.stale ? <Badge tone="warn">{t("stale")}</Badge> : null}{r.verified ? <Badge tone="ok" icon="check">{t("verified")}</Badge> : null}
                  <Button size="sm" onClick={() => setItem(r)}>{t("review")}</Button>
                </li>
              ))}
            </ul>
          )}
          <div style={{ padding: 12 }}><Pagination page={page} pages={pages} onChange={setPage} total={queue.data?.count} /></div>
        </QueryBoundary>
      </Panel>
      {item ? <VerifyDialog item={{ type: item.type, id: item.id, label: item.label || bi(item.service_name) }} amountMinor={item.amount_minor} onClose={() => setItem(null)} onDone={() => void qc.invalidateQueries({ queryKey: ["staff"] })} /> : null}
    </>
  );
}

function Lifecycle() {
  const t = useTranslations("staff.services");
  const { bi, n, locale } = useLoc();
  const lc = useQuery({ queryKey: ["catalogue", "lifecycles"], queryFn: ({ signal }) => A.getLifecycles(signal), staleTime: 600_000 });
  const svc = useQuery({ queryKey: ["staff", "catalogue-services"], queryFn: ({ signal }) => A.listCatalogueServices(signal) });
  const stats = useQuery({ queryKey: ["staff", "lifecycle", "stats"], queryFn: ({ signal }) => A.getLifecycleStats(signal), staleTime: 60_000, retry: false });
  const byId = new Map((svc.data ?? []).map((x) => [x.id, x]));
  const [pick, setPick] = useState<{ company: string; employee: string }>({ company: "", employee: "" });
  const block = (kind: "company" | "employee", title: string, items: A.Lifecycles["company"]) => {
    const cur = items.find((p) => p.id === pick[kind]) ?? items[0];
    return (
      <Panel title={title} id={`lc-${kind}`} flush>
        <div className={s.body}>
          <div className={s.lcRow} role="group" aria-label={title}>
            {items.map((p, i) => (
              <button key={p.id} type="button" className={`${s.lcTile} ${cur?.id === p.id ? s.lcOn : ""}`} aria-pressed={cur?.id === p.id} onClick={() => setPick((c) => ({ ...c, [kind]: p.id }))}>
                <span className={s.lcN}>{n(i + 1)}</span><b>{bi(p.name)}</b><small className={s.muted}>{t("lcServices", { n: p.services.length })}</small>
              </button>
            ))}
          </div>
          {cur ? <h4 className={s.lcH}>{t("lcAfter", { stage: bi(cur.name) })}</h4> : null}
        </div>
        {cur ? <StageInsights stats={stats.data?.stages.find((x) => x.id === cur.id && x.kind === kind)} stage={{ id: cur.id, kind }} /> : null}
        {cur ? (
          <div className={s.tableWrap} tabIndex={0}>
            <table className={s.tbl}>
              <caption className={s.sr}>{title}</caption>
              <thead><tr><th scope="col">{t("service")}</th><th scope="col">{t("authority")}</th><th scope="col" className={s.end}>{t("ourFee")}</th><th scope="col"><span className={s.sr}>{t("actions")}</span></th></tr></thead>
              <tbody>
                {cur.services.map((id) => {
                  const x = byId.get(id);
                  return (
                    <tr key={id}>
                      <td><b>{x ? bi(x.name) : id}</b>{x?.active === false ? <> <Badge tone="neutral" dot={false}>{t("inactive")}</Badge></> : null}</td>
                      <td>{x ? <span className={s.tag}>{x.authority.code}</span> : "-"}</td>
                      <td className={`${s.end} ${s.num}`}>{x ? (x.our_fee.amount_minor === null ? <Badge tone="neutral" dot={false}>{t("notSet")}</Badge> : formatMoney(x.our_fee.amount_minor, locale)) : "-"}</td>
                      <td><Button size="sm" variant="ghost" href={`/staff/services?tab=pricing&service=${encodeURIComponent(id)}`}>{t("openService")}</Button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
        {cur ? <Campaigns stage={{ id: cur.id, kind, name: cur.name }} /> : null}
      </Panel>
    );
  };
  return (
    <QueryBoundary q={lc} rows={4}>
      <div className={s.stack}>
        <Callout tone="info" icon="sparkle">{t("lcNote")}</Callout>
        {lc.data ? <>{block("employee", t("lcEmployee"), lc.data.employee)}{block("company", t("lcCompany"), lc.data.company)}</> : null}
      </div>
    </QueryBoundary>
  );
}

function Modules() {
  const t = useTranslations("staff.services");
  const { bi } = useLoc();
  const m = useQuery({ queryKey: ["catalogue", "modules"], queryFn: ({ signal }) => A.getModules(signal), staleTime: 600_000 });
  const list = (m.data as { id: string; name: A.Bi; text: A.Bi }[] | undefined) ?? [];
  return (
    <QueryBoundary q={m} rows={3}>
      <p className={s.muted}>{t("modulesSub")}</p>
      <div className={s.grid3}>{list.map((x) => (<Panel key={x.id} title={bi(x.name)} id={`md-${x.id}`}><p style={{ margin: 0 }}>{bi(x.text)}</p></Panel>))}</div>
    </QueryBoundary>
  );
}

