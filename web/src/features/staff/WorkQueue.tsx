"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, Drawer } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input, Select } from "@/components/ui/forms/Input";
import { Icon } from "@/components/ui/icons";
import { daysLeft } from "@/lib/format";
import * as A from "./api";
import { NewRequestButton } from "./NewRequest";
import { Callout, DocStatus, PageHead, Panel, PriorityChip, QueryBoundary, ReqStatus, Seg, StageDots, css as s, useCan, useLoc, useNotify } from "./kit";

type Filters = { q: string; authority: string; category: string; officer: string; flag: "" | "mine" | "unassigned" | "breached" | "stuck"; status: string; company: string };
const EMPTY: Filters = { q: "", authority: "", category: "", officer: "", flag: "", status: "", company: "" };
const STAGES = [1, 2, 3, 4, 5, 6];

function toApi(f: Filters): A.RequestFilters {
  return { q: f.q.trim() || undefined, authority: f.authority || undefined, category: f.category || undefined, officer: f.officer || undefined, status: f.status || undefined, company: f.company || undefined, mine: f.flag === "mine", unassigned: f.flag === "unassigned", breached: f.flag === "breached", stuck: f.flag === "stuck", page_size: 200 };
}

export function SlaChip({ r }: { r: A.StaffRequest }) {
  const t = useTranslations("staff.queue");
  if (r.stage >= 5 && !r.sla_breached) return <Badge tone="ok">{t("slaMet")}</Badge>;
  if (r.sla_breached) return <Badge tone="bad">{t("slaLate")}</Badge>;
  if (!r.sla_due_date) return null;
  const d = daysLeft(r.sla_due_date);
  if (d <= 0) return <Badge tone="warn">{t("slaToday")}</Badge>;
  if (d === 1) return <Badge tone="warn">{t("slaTomorrow")}</Badge>;
  return <Badge tone="neutral" dot={false}>{t("slaLeft", { n: d })}</Badge>;
}

export function WorkQueue() {
  const t = useTranslations("staff.queue");
  const tc = useTranslations("staff.common");
  const { bi, n, d, locale } = useLoc();
  const router = useRouter();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const sp = useSearchParams();
  const canAssign = useCan("assign");
  const canBulk = useCan("bulk");
  const [f, setF] = useState<Filters>({ ...EMPTY, company: sp.get("company") ?? "", flag: (["mine", "unassigned", "breached", "stuck"].includes(sp.get("show") ?? "") ? sp.get("show") : "") as Filters["flag"] });
  const [view, setView] = useState<"board" | "list">("board");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [quick, setQuick] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [viewName, setViewName] = useState("");
  const [bulkDlg, setBulkDlg] = useState<null | "stage" | "officer">(null);
  const [bulkStage, setBulkStage] = useState("2");
  const [bulkOfficer, setBulkOfficer] = useState("");
  useEffect(() => { try { const v = localStorage.getItem("pq.staff.queueView"); if (v === "list" || v === "board") setView(v); } catch { /* storage may be blocked */ } }, []);
  const setViewMode = (v: "board" | "list") => { setView(v); try { localStorage.setItem("pq.staff.queueView", v); } catch { /* ignore */ } };

  const api = toApi(f);
  const board = useQuery({ queryKey: ["staff", "board", api], queryFn: ({ signal }) => A.getBoard(api, signal), placeholderData: (p) => p, refetchInterval: 60_000 });
  const team = useQuery({ queryKey: ["staff", "users-lite"], queryFn: () => A.listStaffUsers(), staleTime: 300_000, retry: false });
  const views = useQuery({ queryKey: ["staff", "views"], queryFn: () => A.listSavedViews(), retry: false });
  const all = useMemo(() => STAGES.flatMap((st) => board.data?.board?.[String(st)] ?? []), [board.data]);
  const authorities = useMemo(() => [...new Set(all.map((r) => r.service?.authority).filter(Boolean) as string[])].sort(), [all]);
  const categories = useMemo(() => [...new Set(all.map((r) => r.service?.category).filter(Boolean) as string[])].sort(), [all]);
  const officers = team.data?.filter((u) => ["officer", "senior_officer", "manager"].includes(u.role)) ?? [];

  const move = useMutation({
    mutationFn: ({ ref, stage }: { ref: string; stage: number }) => A.transition(ref, { stage }),
    onSuccess: (_d, v) => { ok(t("moved", { ref: v.ref, stage: v.stage })); void qc.invalidateQueries({ queryKey: ["staff"] }); },
    onError: (e) => fail(e),
  });
  const bulk = useMutation({
    mutationFn: async () => {
      const refs = [...sel];
      return bulkDlg === "stage" ? A.bulkRequests("status", { refs, stage: Number(bulkStage) }) : A.bulkRequests("assign", { refs, officer: Number(bulkOfficer) });
    },
    onSuccess: () => { ok(t("bulkDone", { n: sel.size })); setSel(new Set()); setBulkDlg(null); void qc.invalidateQueries({ queryKey: ["staff"] }); },
    onError: (e) => fail(e),
  });
  const saveV = useMutation({
    mutationFn: () => A.saveView({ name: viewName.trim(), filters: f as unknown as Record<string, unknown> }),
    onSuccess: () => { ok(t("viewSaved")); setSaveOpen(false); setViewName(""); void qc.invalidateQueries({ queryKey: ["staff", "views"] }); },
    onError: (e) => fail(e),
  });
  const delV = useMutation({ mutationFn: (id: number) => A.deleteView(id), onSuccess: () => void qc.invalidateQueries({ queryKey: ["staff", "views"] }), onError: (e) => fail(e) });

  const onDrop = (stage: number) => {
    setOver(null);
    const ref = drag;
    setDrag(null);
    if (!ref) return;
    const r = all.find((x) => x.ref === ref);
    if (r && r.stage !== stage) move.mutate({ ref, stage });
  };
  const toggle = (ref: string) => setSel((c) => { const x = new Set(c); if (x.has(ref)) x.delete(ref); else x.add(ref); return x; });
  const total = all.length;
  const title = (r: A.StaffRequest) => bi(r.bundle?.name ?? r.service?.name);
  const stageLabel = (st: number) => { const r = all.find((x) => x.stages?.length); return r ? bi(r.stages.find((x) => x.n === st)?.label) : t(`stage${st}` as "stage1"); };

  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub", { n: total })}
        actions={
          <>
            <NewRequestButton />
            <Seg label={t("viewMode")} value={view} onChange={setViewMode} options={[["board", t("board")], ["list", t("list")]]} />
            <Button variant="soft" icon="plus" onClick={() => setSaveOpen(true)}>{t("saveView")}</Button>
          </>
        } />
      <Panel flush>
        <div className={s.toolbar} style={{ paddingTop: 14 }}>
          <div className={s.toolbarGrow}><Input label={t("search")} type="search" icon="search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder={t("searchPlaceholder")} /></div>
          <Select label={t("authority")} value={f.authority} onChange={(e) => setF({ ...f, authority: e.target.value })} options={[{ value: "", label: tc("all") }, ...authorities.map((a) => ({ value: a, label: a }))]} />
          <Select label={t("category")} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} options={[{ value: "", label: tc("all") }, ...categories.map((a) => ({ value: a, label: a }))]} />
          <Select label={t("officer")} value={f.officer} onChange={(e) => setF({ ...f, officer: e.target.value })} options={[{ value: "", label: tc("all") }, ...officers.map((u) => ({ value: String(u.id), label: bi(u.name) }))]} />
          <Seg label={t("show")} value={f.flag || "all"} onChange={(v) => setF({ ...f, flag: v === "all" ? "" : (v as Filters["flag"]) })} options={[["all", tc("all")], ["mine", t("mine")], ["unassigned", t("unassigned")], ["breached", t("breached")], ["stuck", t("stuck")]]} />
          {f.company ? <Badge tone="info" dot={false}>{t("companyFilter", { id: f.company })}</Badge> : null}
          {(f.q || f.authority || f.category || f.officer || f.flag || f.company) ? <Button variant="ghost" onClick={() => setF(EMPTY)}>{tc("clear")}</Button> : null}
        </div>
        {views.data && views.data.length > 0 ? (
          <div className={s.toolbar} aria-label={t("savedViews")}>
            <span className={s.muted}>{t("savedViews")}</span>
            {views.data.map((v) => (
              <span key={v.id} className={s.row}>
                <Button size="sm" variant="soft" onClick={() => setF({ ...EMPTY, ...(v.filters as Partial<Filters>) })}>{v.name}</Button>
                <Button size="sm" variant="ghost" aria-label={t("deleteView", { name: v.name })} icon="x" onClick={() => delV.mutate(v.id)} />
              </span>
            ))}
          </div>
        ) : null}
      </Panel>

      <div aria-live="polite" className={s.sr}>{move.isPending ? t("moving") : ""}</div>
      <QueryBoundary q={board} rows={5} label={t("loading")}>
        {total === 0 ? (
          <EmptyState icon="file" title={t("emptyTitle")} text={t("emptyText")} action={f.q || f.flag || f.authority || f.category || f.officer ? <Button variant="soft" onClick={() => setF(EMPTY)}>{tc("clear")}</Button> : undefined} />
        ) : view === "board" ? (
          <>
            <p className={s.muted} style={{ fontSize: 12.5 }}>{t("dragHint")}</p>
            <div className={s.board} role="list" aria-label={t("board")}>
              {STAGES.map((st) => {
                const cards = board.data?.board?.[String(st)] ?? [];
                return (
                  <div key={st} role="listitem" className={`${s.col} ${over === st ? s.over : ""}`} onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(st); } }} onDragLeave={() => setOver((c) => (c === st ? null : c))} onDrop={(e) => { e.preventDefault(); onDrop(st); }}>
                    <div className={s.colHead}><span>{n(st)}. {stageLabel(st)}</span><small className={s.num}>{n(board.data?.counts?.[String(st)] ?? cards.length)}</small></div>
                    <div className={s.cards}>
                      {cards.length === 0 ? <div className={s.emptyCol}>{t("emptyStage")}</div> : null}
                      {cards.map((r) => (
                        <article key={r.ref} className={`${s.card} ${drag === r.ref ? s.drag : ""}`} tabIndex={0} aria-label={`${r.ref} ${title(r)}`}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === "Enter") { e.preventDefault(); setQuick(r.ref); return; }
                            if (e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
                              e.preventDefault();
                              const fwd = (e.key === "ArrowRight") !== (locale === "ar");
                              const to = r.stage + (fwd ? 1 : -1);
                              if (to >= 1 && to <= 6) move.mutate({ ref: r.ref, stage: to });
                            }
                          }}
                          draggable onDragStart={(e) => { setDrag(r.ref); e.dataTransfer.setData("text/plain", r.ref); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDrag(null); setOver(null); }} data-testid={`card-${r.ref}`}>
                          <div className={s.cardTop}>
                            <Link href={`/staff/requests/${r.ref}`} className={`${s.lnk} ${s.mono}`}>{r.ref}</Link>
                            <span className={s.row}><PriorityChip priority={r.priority} /><SlaChip r={r} /></span>
                          </div>
                          <div className={s.cardTitle}>{title(r)}</div>
                          <div className={s.cardSub}>{r.owner.name}</div>
                          <div className={`${s.row} ${s.wrap}`}>
                            <ReqStatus status={r.status} />
                            {r.stuck ? <Badge tone="warn">{t("stuckChip")}</Badge> : null}
                            {r.escalated ? <Badge tone="bad">{t("escalated")}</Badge> : null}
                            {r.open_documents > 0 ? <Badge tone="info" icon="file">{n(r.open_documents)}</Badge> : null}
                          </div>
                          <div className={`${s.row} ${s.cardSub}`}>
                            <Icon name="user" size={13} />
                            <span className={s.grow}>{r.officer ? (locale === "ar" && r.officer.name_ar ? r.officer.name_ar : r.officer.name) : t("noOfficer")}</span>
                            <button type="button" className={s.iconBtn} aria-label={t("quickView", { ref: r.ref })} onClick={() => setQuick(r.ref)}><Icon name="eye" size={16} /></button>
                            <MoveButtons r={r} onMove={(stage) => move.mutate({ ref: r.ref, stage })} />
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <Panel flush>
            <div className={s.tableWrap} tabIndex={0}>
              <table className={s.tbl}>
                <caption className={s.sr}>{t("title")}</caption>
                <thead>
                  <tr>
                    {canBulk ? <th scope="col" className={s.checkboxCol}><Checkbox label={<span className={s.sr}>{t("selectAll")}</span>} checked={sel.size === all.length && all.length > 0} onChange={() => setSel(sel.size === all.length ? new Set() : new Set(all.map((r) => r.ref)))} /></th> : null}
                    <th scope="col">{t("ref")}</th><th scope="col">{t("service")}</th><th scope="col">{t("client")}</th><th scope="col">{t("stage")}</th><th scope="col">{t("status")}</th><th scope="col">{t("sla")}</th><th scope="col">{t("officer")}</th><th scope="col">{t("opened")}</th>
                  </tr>
                </thead>
                <tbody>
                  {all.map((r) => (
                    <tr key={r.ref} className={s.click} onClick={() => router.push(`/staff/requests/${r.ref}`)}>
                      {canBulk ? <td onClick={(e) => e.stopPropagation()}><Checkbox label={<span className={s.sr}>{r.ref}</span>} checked={sel.has(r.ref)} onChange={() => toggle(r.ref)} /></td> : null}
                      <td><Link href={`/staff/requests/${r.ref}`} className={`${s.lnk} ${s.mono}`} onClick={(e) => e.stopPropagation()}>{r.ref}</Link></td>
                      <td>{title(r)}</td><td>{r.owner.name}</td>
                      <td><StageDots stage={r.stage} label={stageLabel(r.stage)} /></td>
                      <td><ReqStatus status={r.status} /></td><td><SlaChip r={r} /></td>
                      <td>{r.officer ? r.officer.name : <span className={s.muted}>{t("noOfficer")}</span>}</td>
                      <td>{d(r.opened_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </QueryBoundary>

      {sel.size > 0 && view === "list" ? (
        <div className={s.bulk} role="region" aria-label={t("bulkActions")}>
          <b>{t("selected", { n: sel.size })}</b>
          <Button size="sm" variant="soft" onClick={() => setBulkDlg("stage")}>{t("bulkMove")}</Button>
          {canAssign ? <Button size="sm" variant="soft" icon="user" onClick={() => setBulkDlg("officer")}>{t("bulkAssign")}</Button> : null}
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>{tc("clear")}</Button>
        </div>
      ) : null}
      {view === "board" && canBulk ? <Callout tone="info" icon="sparkle">{t("bulkHint")}</Callout> : null}

      {quick ? <QuickDrawer reference={quick} onClose={() => setQuick(null)} /> : null}
      <Dialog open={saveOpen} onClose={() => setSaveOpen(false)} title={t("saveView")} description={t("saveViewHelp")}
        footer={<><Button variant="ghost" onClick={() => setSaveOpen(false)}>{tc("cancel")}</Button><Button loading={saveV.isPending} disabled={viewName.trim().length < 2} onClick={() => saveV.mutate()}>{tc("save")}</Button></>}>
        <Input label={t("viewName")} value={viewName} onChange={(e) => setViewName(e.target.value)} />
      </Dialog>
      <Dialog open={bulkDlg !== null} onClose={() => setBulkDlg(null)} title={bulkDlg === "stage" ? t("bulkMove") : t("bulkAssign")}
        footer={<><Button variant="ghost" onClick={() => setBulkDlg(null)}>{tc("cancel")}</Button><Button loading={bulk.isPending} disabled={bulkDlg === "officer" && !bulkOfficer} onClick={() => bulk.mutate()}>{tc("apply")}</Button></>}>
        {bulkDlg === "stage" ? (
          <Select label={t("stage")} value={bulkStage} onChange={(e) => setBulkStage(e.target.value)} options={STAGES.map((x) => ({ value: String(x), label: `${n(x)}. ${stageLabel(x)}` }))} />
        ) : (
          <Select label={t("officer")} value={bulkOfficer} onChange={(e) => setBulkOfficer(e.target.value)} placeholder={tc("choose")} options={officers.map((u) => ({ value: String(u.id), label: bi(u.name) }))} />
        )}
      </Dialog>
    </div>
  );
}

function MoveButtons({ r, onMove }: { r: A.StaffRequest; onMove: (stage: number) => void }) {
  const t = useTranslations("staff.queue");
  return (
    <span className={s.moveRow}>
      <button type="button" className={s.iconBtn} aria-label={t("movePrev", { ref: r.ref })} disabled={r.stage <= 1} onClick={() => onMove(r.stage - 1)}>
        <span style={{ display: "inline-flex", transform: "rotate(180deg)" }}><Icon name="chevron-right" size={16} flip /></span>
      </button>
      <button type="button" className={s.iconBtn} aria-label={t("moveNext", { ref: r.ref })} disabled={r.stage >= 6} onClick={() => onMove(r.stage + 1)}>
        <Icon name="chevron-right" size={16} flip />
      </button>
    </span>
  );
}

/** Quick view of a request without leaving the board: who, SLA, documents, fees and the next step. */
function QuickDrawer({ reference, onClose }: { reference: string; onClose: () => void }) {
  const t = useTranslations("staff.queue");
  const { bi, d, locale } = useLoc();
  const q = useQuery({ queryKey: ["staff", "request", reference], queryFn: ({ signal }) => A.getRequest(reference, signal) });
  const r = q.data;
  return (
    <Drawer open onClose={onClose} title={reference} footer={<Button href={`/staff/requests/${reference}`} iconEnd="arrow">{t("openFull")}</Button>}>
      {q.isLoading ? <p className={s.muted}>{t("loading")}</p> : null}
      {r ? (
        <div className={s.form}>
          <b>{bi(r.bundle?.name ?? r.service?.name)}</b>
          <dl className={s.dl}>
            <dt>{t("client")}</dt><dd>{r.owner.name}</dd>
            <dt>{t("stage")}</dt><dd><StageDots stage={r.stage} label={bi(r.stages.find((x) => x.n === r.stage)?.label)} /> {bi(r.stages.find((x) => x.n === r.stage)?.label)}</dd>
            <dt>{t("status")}</dt><dd><ReqStatus status={r.status} /></dd>
            <dt>{t("sla")}</dt><dd>{d(r.sla_due_date)} <SlaChip r={r} /></dd>
            <dt>{t("officer")}</dt><dd>{r.officer ? (locale === "ar" && r.officer.name_ar ? r.officer.name_ar : r.officer.name) : t("noOfficer")}</dd>
          </dl>
          <h3 style={{ fontSize: 13.5, margin: 0 }}>{t("documents")}</h3>
          <ul className={s.chk}>{r.documents.map((x) => (<li key={x.id}><span>{bi(x.name)}</span><DocStatus status={x.status} /></li>))}</ul>
        </div>
      ) : null}
    </Drawer>
  );
}
