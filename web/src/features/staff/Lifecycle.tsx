"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select, Textarea } from "@/components/ui/forms/Input";
import { formatMoney } from "@/lib/format";
import * as A from "./api";
import { Callout, Panel, QueryBoundary, css as s, useCan, useLoc, useNotify } from "./kit";

/** Stage figures from GET /staff/lifecycle/: clients and prospects, potential revenue with its basis, then the campaigns of the stage. */
export function StageInsights({ stats, stage }: { stats: A.LifecycleStage | undefined; stage: { id: string; kind: "employee" | "company" } }) {
  const t = useTranslations("staff.lifecycle");
  const { bi, n, locale } = useLoc();
  if (!stats) return null;
  return (
    <div className={s.body}>
      <div className={s.kpis}>
        <div className={s.kpi}><span className={s.kpiL}>{stage.kind === "employee" ? t("employees") : t("clients")}</span><span className={s.kpiV}>{n(stats.clients)}</span></div>
        <div className={s.kpi}><span className={s.kpiL}>{t("prospects")}</span><span className={s.kpiV}>{n(stats.prospects)}</span></div>
        <div className={s.kpi}><span className={s.kpiL}>{t("potential")}</span><span className={s.kpiV}>{formatMoney(stats.potential_revenue_minor, locale)}</span></div>
        <div className={s.kpi}><span className={s.kpiL}>{t("orders")}</span><span className={s.kpiV}>{n(stats.orders)}</span></div>
      </div>
      <p className={`${s.small} ${s.muted}`}>{bi(stats.basis)}{stats.unpriced_services > 0 ? ` ${t("unpriced", { n: stats.unpriced_services })}` : ""}</p>
    </div>
  );
}

/** Campaigns of one stage: list, create a draft, send with a dry-run preview first (an in-app notice to the owners of the companies in the stage). */
export function Campaigns({ stage }: { stage: { id: string; kind: "employee" | "company"; name: A.Bi } }) {
  const t = useTranslations("staff.lifecycle");
  const { bi, d, n } = useLoc();
  const canEdit = useCan("assign"); // staff.companies.edit
  const [create, setCreate] = useState(false);
  const [send, setSend] = useState<A.Campaign | null>(null);
  const q = useQuery({ queryKey: ["staff", "campaigns", stage.id], queryFn: ({ signal }) => A.listCampaigns(stage.id, signal), retry: false });
  const rows = q.data?.results ?? [];
  return (
    <Panel title={t("campaigns")} id={`lc-camp-${stage.kind}`} flush right={canEdit ? <Button size="sm" variant="soft" icon="plus" onClick={() => setCreate(true)}>{t("newCampaign")}</Button> : null}>
      <QueryBoundary q={q} rows={2}>
        {rows.length === 0 ? <div className={s.body}><EmptyState icon="mail" title={t("campEmpty")} text={canEdit ? t("campEmptyText") : undefined} /></div> : (
          <ul className={s.list}>
            {rows.map((c) => (
              <li key={c.id}>
                <div className={s.grow}><b>{bi(c.title)}</b><div className={`${s.small} ${s.muted}`}>{bi(c.body)}</div>{c.sent_at ? <div className={`${s.small} ${s.muted}`}>{t("sentOn", { date: d(c.sent_at), n: n(c.recipients) })}</div> : null}</div>
                <Badge tone={c.status === "sent" ? "ok" : "neutral"}>{c.status === "sent" ? t("sent") : t("draft")}</Badge>
                {c.status === "draft" && canEdit ? <Button size="sm" icon="mail" onClick={() => setSend(c)}>{t("send")}</Button> : null}
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
      {create ? <NewCampaign stage={stage} onClose={() => setCreate(false)} /> : null}
      {send ? <SendCampaign campaign={send} onClose={() => setSend(null)} /> : null}
    </Panel>
  );
}

function NewCampaign({ stage, onClose }: { stage: { id: string; kind: "employee" | "company"; name: A.Bi }; onClose: () => void }) {
  const t = useTranslations("staff.lifecycle");
  const tc = useTranslations("staff.common");
  const qc = useQueryClient();
  const { bi } = useLoc();
  const { ok, fail } = useNotify();
  const [titleEn, setTitleEn] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const [service, setService] = useState("");
  const svc = useQuery({ queryKey: ["staff", "lifecycle", "stats"], queryFn: ({ signal }) => A.getLifecycleStats(signal), staleTime: 60_000 });
  const services = svc.data?.stages.find((x) => x.id === stage.id && x.kind === stage.kind)?.services ?? [];
  const m = useMutation({
    mutationFn: () => A.createCampaign({ kind: stage.kind, stage: stage.id, title_en: titleEn.trim(), ...(titleAr.trim() ? { title_ar: titleAr.trim() } : {}), body_en: bodyEn.trim(), ...(bodyAr.trim() ? { body_ar: bodyAr.trim() } : {}), ...(service ? { service } : {}) }),
    onSuccess: () => { ok(t("created")); void qc.invalidateQueries({ queryKey: ["staff", "campaigns"] }); onClose(); },
    onError: fail,
  });
  return (
    <Dialog open onClose={onClose} title={t("newTitle", { stage: bi(stage.name) })} description={t("newHelp")} dismissOnScrim={false}
      footer={<><Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button loading={m.isPending} disabled={!titleEn.trim() || !bodyEn.trim()} onClick={() => m.mutate()}>{t("saveDraft")}</Button></>}>
      <div className={s.form}>
        <div className={s.fgrid}>
          <Input label={t("titleEn")} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} maxLength={200} required />
          <Input label={t("titleAr")} value={titleAr} onChange={(e) => setTitleAr(e.target.value)} dir="rtl" maxLength={200} optional />
        </div>
        <Textarea label={t("bodyEn")} value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} rows={3} maxLength={500} required />
        <Textarea label={t("bodyAr")} value={bodyAr} onChange={(e) => setBodyAr(e.target.value)} rows={3} dir="rtl" maxLength={500} optional />
        <Select label={t("service")} value={service} onChange={(e) => setService(e.target.value)} options={[{ value: "", label: t("noService") }, ...services.map((x) => ({ value: x.id, label: bi(x.name) }))]} />
      </div>
    </Dialog>
  );
}

function SendCampaign({ campaign, onClose }: { campaign: A.Campaign; onClose: () => void }) {
  const t = useTranslations("staff.lifecycle");
  const tc = useTranslations("staff.common");
  const qc = useQueryClient();
  const { bi, n } = useLoc();
  const { ok, fail } = useNotify();
  const preview = useQuery({ queryKey: ["staff", "campaign-preview", campaign.id], queryFn: () => A.sendCampaign(campaign.id, true), retry: false, staleTime: 0, gcTime: 0 });
  const go = useMutation({
    mutationFn: () => A.sendCampaign(campaign.id, false),
    onSuccess: (r) => { ok(t("sentOk", { n: n(r.recipients) })); void qc.invalidateQueries({ queryKey: ["staff", "campaigns"] }); onClose(); },
    onError: fail,
  });
  const p = preview.data;
  return (
    <Dialog open onClose={onClose} title={t("sendTitle", { title: bi(campaign.title) })} description={t("sendHelp")} dismissOnScrim={false}
      footer={<><Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button><Button icon="mail" loading={go.isPending} disabled={!p || p.recipients === 0} onClick={() => go.mutate()}>{t("sendNow")}</Button></>}>
      <QueryBoundary q={preview} rows={2}>
        {p ? <Callout tone={p.recipients ? "info" : "warn"} icon="mail">{p.recipients ? t("previewCount", { recipients: n(p.recipients), companies: n(p.companies) }) : t("previewNone")}</Callout> : null}
      </QueryBoundary>
      <p className={`${s.small} ${s.muted}`}>{t("onceOnly")}</p>
    </Dialog>
  );
}
