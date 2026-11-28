"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input, Select } from "@/components/ui/forms/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Tabs } from "@/components/ui/Tabs";
import { formatMoney } from "@/lib/format";
import * as A from "./api";
import { PartnerInviteDialog } from "./PartnerInvite";
import { Bubble, Callout, Kpi, PageHead, Panel, QueryBoundary, ScoreBar, css as s, downloadCsv, useCan, useLoc, useNotify } from "./kit";

const ROLES = ["officer", "senior_officer", "manager", "finance", "admin"];

/* ------------------------------ team ------------------------------ */
export function Team() {
  const t = useTranslations("staff.team");
  const [tab, setTab] = useState("workload");
  const canUsers = useCan("users");
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} />
      <Tabs label={t("title")} value={tab} onChange={setTab} tabs={[{ id: "workload", label: t("tWorkload") }, { id: "users", label: t("tUsers") }, { id: "roles", label: t("tRoles") }]} />
      {tab === "workload" ? <Workload /> : null}
      {tab === "users" ? <Users canManage={canUsers} /> : null}
      {tab === "roles" ? <Roles /> : null}
    </div>
  );
}

function Workload() {
  const t = useTranslations("staff.team");
  const tc = useTranslations("staff.common");
  const { bi, n } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canAssign = useCan("assign");
  const w = useQuery({ queryKey: ["staff", "workload"], queryFn: ({ signal }) => A.getWorkload(signal) });
  const [reb, setReb] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rows = (w.data ?? []).filter((x) => x.role !== "admin" && x.role !== "finance");
  const open = rows.reduce((a, r) => a + r.open, 0);
  const breaches = rows.reduce((a, r) => a + r.breaches, 0);
  const move = useMutation({
    mutationFn: async () => {
      const list = await A.listRequests({ officer: from, page_size: 200 });
      const refs = list.results.filter((r) => r.stage < 6).map((r) => r.ref);
      if (refs.length === 0) return 0;
      await A.bulkRequests("assign", { refs, officer: Number(to) });
      return refs.length;
    },
    onSuccess: (c) => { ok(t("rebalanced", { n: c })); setReb(false); void qc.invalidateQueries({ queryKey: ["staff"] }); },
    onError: fail,
  });
  return (
    <>
      <div className={s.kpis}>
        <Kpi label={t("kOpen")} value={w.isLoading ? "…" : n(open)} />
        <Kpi label={t("kBreaches")} value={w.isLoading ? "…" : n(breaches)} tone={breaches ? "bad" : "ok"} />
        <Kpi label={t("kOfficers")} value={w.isLoading ? "…" : n(rows.length)} />
      </div>
      <Panel flush title={t("tWorkload")} id="wl-title" right={canAssign ? <Button size="sm" variant="soft" icon="refresh" onClick={() => setReb(true)}>{t("rebalance")}</Button> : null}>
        <QueryBoundary q={w} rows={4}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="users" title={t("emptyTitle")} /></div> : (
            <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("tWorkload")}</caption>
              <thead><tr><th scope="col">{t("member")}</th><th scope="col">{t("role")}</th><th scope="col" className={s.end}>{t("open")}</th><th scope="col" className={s.end}>{t("needsDocs")}</th><th scope="col" className={s.end}>{t("breaches")}</th><th scope="col">{t("utilisation")}</th></tr></thead>
              <tbody>{rows.map((r) => (<tr key={r.id}><td><span className={s.who}><Avatar name={bi(r.name)} size="sm" decorative />{bi(r.name)}</span></td><td>{t(`role_${r.role}` as "role_officer")}</td><td className={`${s.end} ${s.num}`}>{n(r.open)}</td><td className={`${s.end} ${s.num}`}>{n(r.needs_docs)}</td><td className={`${s.end} ${s.num}`}>{r.breaches ? <Badge tone="bad" dot={false}>{n(r.breaches)}</Badge> : n(0)}</td><td><ScoreBar value={r.utilisation_pct} /></td></tr>))}</tbody></table></div>
          )}
        </QueryBoundary>
      </Panel>
      <Dialog open={reb} onClose={() => setReb(false)} title={t("rebalance")} description={t("rebalanceHelp")}
        footer={<><Button variant="ghost" onClick={() => setReb(false)}>{tc("cancel")}</Button><Button loading={move.isPending} disabled={!from || !to || from === to} onClick={() => move.mutate()}>{tc("apply")}</Button></>}>
        <div className={s.form}>
          <Select label={t("fromOfficer")} value={from} onChange={(e) => setFrom(e.target.value)} placeholder={tc("choose")} options={rows.map((r) => ({ value: String(r.id), label: `${bi(r.name)} (${n(r.open)})` }))} />
          <Select label={t("toOfficer")} value={to} onChange={(e) => setTo(e.target.value)} placeholder={tc("choose")} options={rows.map((r) => ({ value: String(r.id), label: `${bi(r.name)} (${n(r.open)})` }))} />
        </div>
      </Dialog>
    </>
  );
}

function Users({ canManage }: { canManage: boolean }) {
  const t = useTranslations("staff.team");
  const tc = useTranslations("staff.common");
  const { bi } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const q = useQuery({ queryKey: ["staff", "users"], queryFn: () => A.listStaffUsers() });
  const [dlg, setDlg] = useState<null | { id: number | null; full_name: string; full_name_ar: string; email: string; password: string; role: string; capacity: string; active: boolean }>(null);
  const save = useMutation({
    mutationFn: () => {
      const d = dlg!;
      return d.id ? A.patchStaffUser(d.id, { full_name: d.full_name, full_name_ar: d.full_name_ar, role: d.role, capacity: Number(d.capacity) || 40, active: d.active }) : A.createStaffUser({ email: d.email, password: d.password, full_name: d.full_name, full_name_ar: d.full_name_ar, role: d.role });
    },
    onSuccess: () => { ok(dlg?.id ? t("userSaved") : t("userCreated")); setDlg(null); void qc.invalidateQueries({ queryKey: ["staff"] }); },
    onError: fail,
  });
  const rows = q.data ?? [];
  return (
    <Panel flush title={t("tUsers")} id="us-title" right={canManage ? <Button size="sm" icon="plus" onClick={() => setDlg({ id: null, full_name: "", full_name_ar: "", email: "", password: "", role: "officer", capacity: "40", active: true })}>{t("newUser")}</Button> : null}>
      {!canManage ? <div className={s.body}><Callout tone="info" icon="lock">{t("adminOnly")}</Callout></div> : null}
      <QueryBoundary q={q} rows={4}>
        <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("tUsers")}</caption>
          <thead><tr><th scope="col">{t("member")}</th><th scope="col">{t("email")}</th><th scope="col">{t("role")}</th><th scope="col">{t("twoFa")}</th><th scope="col">{t("status")}</th>{canManage ? <th scope="col"><span className={s.sr}>{t("actions")}</span></th> : null}</tr></thead>
          <tbody>{rows.map((u) => (<tr key={u.id}><td><span className={s.who}><Avatar name={bi(u.name)} size="sm" decorative />{bi(u.name)}</span></td><td dir="ltr">{u.email}</td><td>{t(`role_${u.role}` as "role_officer")}</td><td>{u.totp_enabled ? <Badge tone="ok">{t("on")}</Badge> : <Badge tone="warn">{t("off")}</Badge>}</td><td>{u.active ? <Badge tone="ok">{t("active")}</Badge> : <Badge tone="neutral">{t("inactive")}</Badge>}</td>
            {canManage ? <td><Button size="sm" variant="soft" onClick={() => setDlg({ id: u.id, full_name: u.name.en, full_name_ar: u.name.ar, email: u.email, password: "", role: u.role, capacity: String(u.capacity), active: u.active })}>{tc("edit")}</Button></td> : null}</tr>))}</tbody></table></div>
      </QueryBoundary>
      <Dialog open={!!dlg} onClose={() => setDlg(null)} title={dlg?.id ? t("editUser") : t("newUser")}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>{tc("cancel")}</Button><Button loading={save.isPending} disabled={!dlg || !dlg.full_name.trim() || (!dlg.id && (!dlg.email.includes("@") || dlg.password.length < 10))} onClick={() => save.mutate()}>{tc("save")}</Button></>}>
        {dlg ? (
          <div className={s.form}>
            <div className={s.fgrid}>
              <Input label={t("nameEn")} value={dlg.full_name} onChange={(e) => setDlg({ ...dlg, full_name: e.target.value })} required />
              <Input label={t("nameAr")} dir="rtl" value={dlg.full_name_ar} onChange={(e) => setDlg({ ...dlg, full_name_ar: e.target.value })} optional />
              <Input label={t("email")} type="email" dir="ltr" value={dlg.email} onChange={(e) => setDlg({ ...dlg, email: e.target.value })} disabled={!!dlg.id} required />
              {!dlg.id ? <Input label={t("password")} type="password" autoComplete="new-password" value={dlg.password} onChange={(e) => setDlg({ ...dlg, password: e.target.value })} hint={t("passwordHint")} required /> : <Input label={t("capacity")} type="number" min={1} value={dlg.capacity} onChange={(e) => setDlg({ ...dlg, capacity: e.target.value })} />}
              <Select label={t("role")} value={dlg.role} onChange={(e) => setDlg({ ...dlg, role: e.target.value })} options={ROLES.map((r) => ({ value: r, label: t(`role_${r}` as "role_officer") }))} />
              {dlg.id ? <Checkbox label={t("active")} checked={dlg.active} onChange={(e) => setDlg({ ...dlg, active: e.target.checked })} /> : null}
            </div>
            <p className={`${s.small} ${s.muted}`}>{t(`roleHelp_${dlg.role}` as "roleHelp_officer")}</p>
          </div>
        ) : null}
      </Dialog>
    </Panel>
  );
}

function Roles() {
  const t = useTranslations("staff.team");
  const q = useQuery({ queryKey: ["roles"], queryFn: ({ signal }) => A.getRoles(signal), staleTime: 3_600_000 });
  const m = (q.data ?? {}) as Record<string, string[]>;
  const staff = ROLES.filter((r) => m[`staff:${r}`]);
  const perms = [...new Set(staff.flatMap((r) => m[`staff:${r}`] ?? []))].sort();
  return (
    <Panel flush title={t("tRoles")} id="rl-title">
      <QueryBoundary q={q} rows={4}>
        <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("tRoles")}</caption>
          <thead><tr><th scope="col">{t("permission")}</th>{staff.map((r) => <th key={r} scope="col" className={s.end}>{t(`role_${r}` as "role_officer")}</th>)}</tr></thead>
          <tbody>{perms.map((p) => (<tr key={p}><td className={s.mono}>{p}</td>{staff.map((r) => <td key={r} className={s.end}>{m[`staff:${r}`]?.includes(p) ? <span aria-label={t("yes")}>●</span> : <span className={s.muted} aria-label={t("no")}>-</span>}</td>)}</tr>))}</tbody></table></div>
      </QueryBoundary>
    </Panel>
  );
}

/* ------------------------------ upsell ------------------------------ */
export function Upsell() {
  const t = useTranslations("staff.upsell");
  const { bi } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const [showDismissed, setShowDismissed] = useState(false);
  const [offer, setOffer] = useState<A.UpsellItem | null>(null);
  const [last, setLast] = useState<A.UpsellItem | null>(null);
  const q = useQuery({ queryKey: ["staff", "upsell", showDismissed], queryFn: ({ signal }) => A.getUpsell(showDismissed, signal) });
  const keyOf = (i: A.UpsellItem) => i.key ?? `${i.type}:${i.company_id}`;
  const refresh = () => qc.invalidateQueries({ queryKey: ["staff", "upsell"] });
  const dismiss = useMutation({ mutationFn: (i: A.UpsellItem) => A.dismissUpsell(keyOf(i), 7), onSuccess: (_r, i) => { setLast(i); ok(t("snoozed")); void refresh(); }, onError: fail });
  const undo = useMutation({ mutationFn: (i: A.UpsellItem) => A.undoDismissUpsell(keyOf(i)), onSuccess: () => { setLast(null); ok(t("restored")); void refresh(); }, onError: fail });
  const all = q.data?.items ?? [];
  const items = all;
  const company = useQuery({ queryKey: ["staff", "company", String(offer?.company_id ?? "")], queryFn: ({ signal }) => A.getCompany(offer!.company_id, signal), enabled: !!offer });
  const contact = company.data?.company.contact as { name?: A.Bi; phone?: string } | null | undefined;
  const text = offer ? t("offerText", { name: contact?.name ? bi(contact.name) : offer.company, reason: bi(offer.reason) }) : "";
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={<Checkbox label={t("showDismissed")} checked={showDismissed} onChange={(e) => setShowDismissed(e.target.checked)} />} />
      {last ? <div aria-live="polite"><Callout tone="info" icon="check-circle">{t("dismissedUndo")} <Button size="sm" variant="soft" loading={undo.isPending} onClick={() => undo.mutate(last)}>{t("undo")}</Button></Callout></div> : null}
      <Panel flush>
        <QueryBoundary q={q} rows={4}>
          {items.length === 0 ? <div className={s.body}><EmptyState icon="trending" title={t("emptyTitle")} text={t("emptyText")} /></div> : (
            <ul className={s.list}>
              {items.map((i) => (<li key={keyOf(i)}><div className={s.grow}><b><Link className={s.lnk} href={`/staff/companies/${i.company_id}`}>{i.company}</Link></b><div className={`${s.small} ${s.muted}`}>{bi(i.reason)}</div></div><Badge tone="gold" dot={false}>{t.has(`type_${i.type}`) ? t(`type_${i.type}` as "type_renewal_without_request") : i.type}</Badge><Button size="sm" variant="soft" icon="mail" onClick={() => setOffer(i)}>{t("offer")}</Button>{i.dismissed ? <><Badge tone="neutral" dot={false}>{t("dismissedBadge")}</Badge><Button size="sm" variant="ghost" loading={undo.isPending && undo.variables === i} onClick={() => undo.mutate(i)}>{t("restore")}</Button></> : <Button size="sm" variant="ghost" loading={dismiss.isPending && dismiss.variables === i} onClick={() => dismiss.mutate(i)}>{t("snooze")}</Button>}<Button size="sm" variant="soft" href={`/staff/companies/${i.company_id}`}>{t("open")}</Button></li>))}
            </ul>
          )}
        </QueryBoundary>
      </Panel>
      <Dialog open={!!offer} onClose={() => setOffer(null)} title={t("offerTitle", { company: offer?.company ?? "" })} description={t("offerHelp")}
        footer={<><Button variant="ghost" onClick={() => setOffer(null)}>{t("close")}</Button><Button variant="soft" icon="file" onClick={() => { void navigator.clipboard?.writeText(text); ok(t("copied")); }}>{t("copy")}</Button>{contact?.phone ? <Button variant="whatsapp" icon="whatsapp" href={`https://wa.me/${contact.phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(text)}`} target="_blank">{t("openWhatsapp")}</Button> : null}</>}>
        <Bubble channel="whatsapp" text={text} />
        <p className={`${s.small} ${s.muted}`}>{t("snoozeNote")}</p>
      </Dialog>
    </div>
  );
}

/* ------------------------------ partners ------------------------------ */
export function Partners() {
  const t = useTranslations("staff.partners");
  const tc = useTranslations("staff.common");
  const { bi, n, locale } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const q = useQuery({ queryKey: ["staff", "partners"], queryFn: ({ signal }) => A.listPartners(signal) });
  const [dlg, setDlg] = useState<null | { id: number | null; name: string; name_ar: string; code: string; type: string; contact_name: string; contact_email: string; contact_phone: string; commission_pct: string; status: string }>(null);
  const save = useMutation({
    mutationFn: () => { const d = dlg!; const body = { name: d.name, name_ar: d.name_ar, contact_name: d.contact_name, contact_email: d.contact_email, contact_phone: d.contact_phone, commission_pct: d.commission_pct, status: d.status }; return A.savePartner(d.id, d.id ? body : { ...body, code: d.code, type: d.type }); },
    onSuccess: () => { ok(t("saved")); setDlg(null); void qc.invalidateQueries({ queryKey: ["staff", "partners"] }); },
    onError: fail,
  });
  const [pay, setPay] = useState<A.Partner | null>(null);
  const [invite, setInvite] = useState<A.Partner | null>(null);
  const detail = useQuery({ queryKey: ["staff", "partner", pay?.id], queryFn: ({ signal }) => A.getPartner(pay!.id, signal), enabled: !!pay });
  const payM = useMutation({ mutationFn: (id: number) => A.payCommission(id), onSuccess: () => { ok(t("paidOk")); void qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: fail });
  const rows = q.data?.results ?? [];
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={<Button icon="plus" onClick={() => setDlg({ id: null, name: "", name_ar: "", code: "", type: "accountant", contact_name: "", contact_email: "", contact_phone: "", commission_pct: "10", status: "invited" })}>{t("new")}</Button>} />
      <div className={s.kpis}>
        <Kpi label={t("kPartners")} value={q.isLoading ? "…" : n(rows.length)} />
        <Kpi label={t("kClients")} value={q.isLoading ? "…" : n(rows.reduce((a, r) => a + r.clients, 0))} />
        <Kpi label={t("kEarned")} value={q.isLoading ? "…" : formatMoney(rows.reduce((a, r) => a + r.earned_minor, 0), locale)} tone="ok" />
        <Kpi label={t("kPending")} value={q.isLoading ? "…" : formatMoney(rows.reduce((a, r) => a + r.pending_minor, 0), locale)} tone="gold" />
      </div>
      <Panel flush>
        <QueryBoundary q={q} rows={3}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="link" title={t("emptyTitle")} text={t("emptyText")} /></div> : (
            <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("title")}</caption>
              <thead><tr><th scope="col">{t("partner")}</th><th scope="col">{t("code")}</th><th scope="col">{t("contact")}</th><th scope="col" className={s.end}>{t("commission")}</th><th scope="col" className={s.end}>{t("clients")}</th><th scope="col" className={s.end}>{t("earned")}</th><th scope="col" className={s.end}>{t("pending")}</th><th scope="col">{t("status")}</th><th scope="col"><span className={s.sr}>{t("actions")}</span></th></tr></thead>
              <tbody>{rows.map((p) => (<tr key={p.id}><td><b>{bi(p.name)}</b><div className={`${s.small} ${s.muted}`}>{t(`type_${p.type}` as "type_other")}</div></td><td className={s.mono}>{p.code}</td><td>{p.contact.name || "-"}<div className={`${s.small} ${s.muted}`} dir="ltr">{p.contact.email}</div></td><td className={`${s.end} ${s.num}`}>{p.commission_pct}%</td><td className={`${s.end} ${s.num}`}>{n(p.clients)}</td><td className={`${s.end} ${s.num}`}>{formatMoney(p.earned_minor, locale)}</td><td className={`${s.end} ${s.num}`}>{formatMoney(p.pending_minor, locale)}</td><td><Badge tone={p.status === "active" ? "ok" : "neutral"}>{p.status}</Badge></td><td><span className={s.rowActions}><Button size="sm" variant="ghost" onClick={() => setInvite(p)}>{t("invite")}</Button>{p.pending_minor > 0 ? <Button size="sm" variant="soft" onClick={() => setPay(p)}>{t("pay")}</Button> : null}<Button size="sm" variant="soft" onClick={() => setDlg({ id: p.id, name: p.name.en, name_ar: p.name.ar, code: p.code, type: p.type, contact_name: p.contact.name, contact_email: p.contact.email, contact_phone: p.contact.phone, commission_pct: p.commission_pct, status: p.status })}>{tc("edit")}</Button></span></td></tr>))}</tbody></table></div>
          )}
        </QueryBoundary>
      </Panel>
      {invite ? <PartnerInviteDialog key={invite.id} partner={invite} onClose={() => setInvite(null)} /> : null}
      <Dialog open={!!pay} onClose={() => setPay(null)} title={t("payTitle", { name: pay ? bi(pay.name) : "" })} description={t("payHelp")} footer={<Button variant="ghost" onClick={() => setPay(null)}>{t("close")}</Button>}>
        {detail.isLoading ? <p className={s.muted}>{t("loading")}</p> : (
          <ul className={s.list} style={{ margin: "0 -16px" }}>
            {(detail.data?.commissions ?? []).map((c) => (<li key={c.id}><span className={`${s.mono} ${s.grow}`}>{c.invoice ?? "-"}</span><b className={s.num}>{formatMoney(c.amount_minor, locale)}</b><Badge tone={c.status === "paid" ? "ok" : "warn"}>{c.status}</Badge>{c.status === "pending" ? <Button size="sm" loading={payM.isPending && payM.variables === c.id} onClick={() => payM.mutate(c.id, { onSuccess: () => void detail.refetch() })}>{t("markPaid")}</Button> : null}</li>))}
            {(detail.data?.commissions ?? []).length === 0 ? <li className={s.muted}>{t("noCommissions")}</li> : null}
          </ul>
        )}
      </Dialog>
      <Dialog open={!!dlg} onClose={() => setDlg(null)} title={dlg?.id ? t("edit") : t("new")}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>{tc("cancel")}</Button><Button loading={save.isPending} disabled={!dlg || !dlg.name.trim() || (!dlg.id && !dlg.code.trim())} onClick={() => save.mutate()}>{tc("save")}</Button></>}>
        {dlg ? (
          <div className={s.form}><div className={s.fgrid}>
            <Input label="English" value={dlg.name} onChange={(e) => setDlg({ ...dlg, name: e.target.value })} required /><Input label="العربية" dir="rtl" value={dlg.name_ar} onChange={(e) => setDlg({ ...dlg, name_ar: e.target.value })} optional />
            {!dlg.id ? <Input label={t("code")} dir="ltr" value={dlg.code} onChange={(e) => setDlg({ ...dlg, code: e.target.value })} hint={t("codeHint")} required /> : null}
            {!dlg.id ? <Select label={t("typeLabel")} value={dlg.type} onChange={(e) => setDlg({ ...dlg, type: e.target.value })} options={["accountant", "law_firm", "landlord", "other"].map((x) => ({ value: x, label: t(`type_${x}` as "type_other") }))} /> : null}
            <Input label={t("contactName")} value={dlg.contact_name} onChange={(e) => setDlg({ ...dlg, contact_name: e.target.value })} optional /><Input label={t("contactEmail")} type="email" dir="ltr" value={dlg.contact_email} onChange={(e) => setDlg({ ...dlg, contact_email: e.target.value })} optional />
            <Input label={t("contactPhone")} dir="ltr" value={dlg.contact_phone} onChange={(e) => setDlg({ ...dlg, contact_phone: e.target.value })} optional /><Input label={t("commission")} type="number" min={0} max={50} value={dlg.commission_pct} onChange={(e) => setDlg({ ...dlg, commission_pct: e.target.value })} />
            <Select label={t("status")} value={dlg.status} onChange={(e) => setDlg({ ...dlg, status: e.target.value })} options={["invited", "active", "paused"].map((x) => ({ value: x, label: x }))} />
          </div></div>
        ) : null}
      </Dialog>
    </div>
  );
}

/* ------------------------------ audit ------------------------------ */
export function AuditLog() {
  const t = useTranslations("staff.audit");
  const tc = useTranslations("staff.common");
  const { d } = useLoc();
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ["staff", "audit", q, action, page], queryFn: ({ signal }) => A.listAudit({ q: q.trim() || undefined, action: action.trim() || undefined, page }, signal), placeholderData: (p) => p });
  const rows = query.data?.results ?? [];
  const pages = Math.max(1, Math.ceil((query.data?.count ?? 0) / 30));
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={<Button variant="soft" icon="download" disabled={rows.length === 0} onClick={() => downloadCsv("audit.csv", [["id", "at", "actor", "action", "entity", "entity_id", "ip"], ...rows.map((r) => [r.id, r.at, r.actor, r.action, r.entity_type, r.entity_id, r.ip])])}>{tc("exportCsv")}</Button>} />
      <Panel flush>
        <div className={s.toolbar} style={{ paddingTop: 14 }}>
          <div className={s.toolbarGrow}><Input label={t("search")} type="search" icon="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <Input label={t("actionFilter")} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} placeholder="catalogue.fee_verified" dir="ltr" />
        </div>
        <QueryBoundary q={query} rows={6}>
          {rows.length === 0 ? <div className={s.body}><EmptyState icon="eye" title={t("emptyTitle")} /></div> : (
            <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("title")}</caption>
              <thead><tr><th scope="col">{t("when")}</th><th scope="col">{t("who")}</th><th scope="col">{t("action")}</th><th scope="col">{t("entity")}</th><th scope="col">{t("details")}</th></tr></thead>
              <tbody>{rows.map((r) => (<tr key={r.id}><td className={s.small}>{d(r.at)} {new Date(r.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</td><td>{r.actor}</td><td className={s.mono}>{r.action}</td><td>{r.entity_type} <span className={s.muted}>#{r.entity_id}</span></td><td className={s.small}>{Object.keys(r.metadata ?? {}).length ? JSON.stringify(r.metadata).slice(0, 120) : "-"}</td></tr>))}</tbody></table></div>
          )}
          <div style={{ padding: 12 }}><Pagination page={page} pages={pages} onChange={setPage} total={query.data?.count} /></div>
        </QueryBoundary>
      </Panel>
    </div>
  );
}
