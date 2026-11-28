"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Select, Textarea } from "@/components/ui/forms/Input";
import * as A from "./api";
import { SetupChecklist } from "./Overview";
import { Callout, PageHead, Panel, QueryBoundary, css as s, useCan, useLoc, useNotify } from "./kit";

interface Form {
  legal_name_en: string; legal_name_ar: string; trade_name_en: string; trade_name_ar: string; cr_no: string; licence_no: string; tax_no: string; tax_details: string;
  address_en: string; address_ar: string; map_url: string; phone: string; whatsapp: string; email: string; support_email: string; support_phone: string;
  hours: { days_en: string; days_ar: string; from: string; to: string }[]; instagram: string; linkedin: string; x: string; facebook: string;
  bank_name: string; bank_account_name: string; bank_iban: string; bank_reference_rules_en: string; bank_reference_rules_ar: string;
}
const fromProfile = (b: A.BusinessFull): Form => ({
  legal_name_en: b.legal_name?.en ?? "", legal_name_ar: b.legal_name?.ar ?? "", trade_name_en: b.trade_name?.en ?? "", trade_name_ar: b.trade_name?.ar ?? "", cr_no: b.cr_no ?? "", licence_no: b.licence_no ?? "", tax_no: b.tax_no ?? "", tax_details: b.tax_details ?? "",
  address_en: b.address?.en ?? "", address_ar: b.address?.ar ?? "", map_url: b.map_url ?? "", phone: b.phone ?? "", whatsapp: b.whatsapp ?? "", email: b.email ?? "", support_email: b.support?.email ?? "", support_phone: b.support?.phone ?? "",
  hours: b.opening_hours?.length ? b.opening_hours : [], instagram: b.social_links?.instagram ?? "", linkedin: b.social_links?.linkedin ?? "", x: b.social_links?.x ?? "", facebook: b.social_links?.facebook ?? "",
  bank_name: b.bank?.bank_name ?? "", bank_account_name: b.bank?.account_name ?? "", bank_iban: b.bank?.iban ?? "", bank_reference_rules_en: b.bank?.reference_rules?.en ?? "", bank_reference_rules_ar: b.bank?.reference_rules?.ar ?? "",
});

export function BusinessSettings() {
  const t = useTranslations("staff.business");
  const tc = useTranslations("staff.common");
  const { bi } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const canEdit = useCan("business");
  const q = useQuery({ queryKey: ["staff", "business"], queryFn: ({ signal }) => A.getBusiness(signal) });
  const [f, setF] = useState<Form | null>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (q.data && !f) setF(fromProfile(q.data)); }, [q.data, f]);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["staff", "business"] }); void qc.invalidateQueries({ queryKey: ["staff", "setup"] }); void qc.invalidateQueries({ queryKey: ["system"] }); };
  const save = useMutation({
    mutationFn: () => {
      const x = f!;
      return A.saveBusiness({
        legal_name_en: x.legal_name_en, legal_name_ar: x.legal_name_ar, trade_name_en: x.trade_name_en, trade_name_ar: x.trade_name_ar, cr_no: x.cr_no, licence_no: x.licence_no, tax_no: x.tax_no, tax_details: x.tax_details,
        address_en: x.address_en, address_ar: x.address_ar, map_url: x.map_url, phone: x.phone, whatsapp: x.whatsapp, email: x.email, support_email: x.support_email, support_phone: x.support_phone,
        opening_hours: x.hours, social_links: Object.fromEntries(Object.entries({ instagram: x.instagram, linkedin: x.linkedin, x: x.x, facebook: x.facebook }).filter(([, v]) => v.trim())),
        bank_name: x.bank_name, bank_account_name: x.bank_account_name, bank_iban: x.bank_iban, bank_reference_rules_en: x.bank_reference_rules_en, bank_reference_rules_ar: x.bank_reference_rules_ar,
      });
    },
    onSuccess: (b) => { ok(t("saved")); setF(fromProfile(b)); refresh(); },
    onError: fail,
  });
  const logo = useMutation({ mutationFn: (file: File) => A.uploadLogo(file), onSuccess: () => { ok(t("logoSaved")); refresh(); }, onError: fail });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((c) => (c ? { ...c, [k]: v } : c));
  const p = q.data;
  const field = (k: keyof Form, label: string, o: { dir?: "ltr" | "rtl"; optional?: boolean; type?: string } = {}) => (
    <Input label={label} value={String(f?.[k] ?? "")} onChange={(e) => set(k, e.target.value as never)} dir={o.dir} type={o.type} optional={o.optional} disabled={!canEdit} />
  );
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} actions={p ? <Badge tone={p.configured ? "ok" : "warn"}>{p.configured ? t("configured") : t("missingN", { n: p.missing.length })}</Badge> : null} />
      {!canEdit ? <Callout tone="info" icon="lock">{t("adminOnly")}</Callout> : null}
      <div className={s.split}>
        <QueryBoundary q={q} rows={6}>
          {f ? (
            <form className={s.stack} onSubmit={(e) => { e.preventDefault(); if (canEdit) save.mutate(); }} noValidate>
              <Panel title={t("identity")} id="bz-id"><div className={s.fgrid}>{field("legal_name_en", t("legalEn"))}{field("legal_name_ar", t("legalAr"), { dir: "rtl" })}{field("trade_name_en", t("tradeEn"))}{field("trade_name_ar", t("tradeAr"), { dir: "rtl" })}{field("cr_no", t("crNo"), { dir: "ltr", optional: true })}{field("licence_no", t("licenceNo"), { dir: "ltr", optional: true })}{field("tax_no", t("taxNo"), { dir: "ltr", optional: true })}{field("tax_details", t("taxDetails"), { optional: true })}</div></Panel>
              <Panel title={t("contact")} id="bz-contact"><div className={s.fgrid}>{field("phone", t("phone"), { dir: "ltr" })}{field("whatsapp", t("whatsapp"), { dir: "ltr" })}{field("email", t("email"), { dir: "ltr", type: "email" })}{field("support_email", t("supportEmail"), { dir: "ltr", optional: true })}{field("support_phone", t("supportPhone"), { dir: "ltr", optional: true })}{field("address_en", t("addressEn"))}{field("address_ar", t("addressAr"), { dir: "rtl" })}{field("map_url", t("mapUrl"), { dir: "ltr", optional: true })}</div></Panel>
              <Panel title={t("hours")} id="bz-hours" right={canEdit ? <Button type="button" size="sm" variant="soft" icon="plus" onClick={() => set("hours", [...f.hours, { days_en: "", days_ar: "", from: "08:00", to: "17:00" }])}>{t("addHours")}</Button> : null}>
                {f.hours.length === 0 ? <p className={s.muted}>{t("noHours")}</p> : f.hours.map((h, i) => (
                  <div key={i} className={s.fgrid} style={{ marginBottom: 10 }}>
                    <Input label={t("daysEn")} value={h.days_en} onChange={(e) => set("hours", f.hours.map((x, k) => (k === i ? { ...x, days_en: e.target.value } : x)))} disabled={!canEdit} />
                    <Input label={t("daysAr")} dir="rtl" value={h.days_ar} onChange={(e) => set("hours", f.hours.map((x, k) => (k === i ? { ...x, days_ar: e.target.value } : x)))} disabled={!canEdit} />
                    <Input label={t("from")} type="time" value={h.from} onChange={(e) => set("hours", f.hours.map((x, k) => (k === i ? { ...x, from: e.target.value } : x)))} disabled={!canEdit} />
                    <Input label={t("to")} type="time" value={h.to} onChange={(e) => set("hours", f.hours.map((x, k) => (k === i ? { ...x, to: e.target.value } : x)))} disabled={!canEdit} />
                    {canEdit ? <div><Button type="button" size="sm" variant="ghost" icon="x" onClick={() => set("hours", f.hours.filter((_, k) => k !== i))}>{t("removeHours")}</Button></div> : null}
                  </div>
                ))}
              </Panel>
              <Panel title={t("social")} id="bz-social"><div className={s.fgrid}>{field("instagram", "Instagram", { dir: "ltr", optional: true })}{field("linkedin", "LinkedIn", { dir: "ltr", optional: true })}{field("x", "X", { dir: "ltr", optional: true })}{field("facebook", "Facebook", { dir: "ltr", optional: true })}</div></Panel>
              <Panel title={t("bank")} id="bz-bank"><p className={`${s.small} ${s.muted}`} style={{ marginTop: 0 }}>{t("bankHelp")}</p><div className={s.fgrid}>{field("bank_name", t("bankName"))}{field("bank_account_name", t("accountName"))}{field("bank_iban", t("iban"), { dir: "ltr" })}<span />
                <Textarea label={t("refRulesEn")} rows={2} value={f.bank_reference_rules_en} onChange={(e) => set("bank_reference_rules_en", e.target.value)} disabled={!canEdit} optional /><Textarea label={t("refRulesAr")} rows={2} dir="rtl" value={f.bank_reference_rules_ar} onChange={(e) => set("bank_reference_rules_ar", e.target.value)} disabled={!canEdit} optional /></div></Panel>
              <Panel title={t("logo")} id="bz-logo">
                <div className={s.row + " " + s.wrap}>
                  {p?.logo_url ? <Image src={p.logo_url} alt={t("logoAlt")} width={200} height={64} unoptimized style={{ maxHeight: 64, width: "auto", objectFit: "contain" }} /> : <span className={s.muted}>{t("noLogo")}</span>}
                  {canEdit ? (<><input ref={logoRef} type="file" accept="image/png,image/jpeg" className={s.sr} aria-label={t("chooseLogo")} onChange={(e) => { const file = e.target.files?.[0]; if (file) logo.mutate(file); e.target.value = ""; }} /><Button type="button" variant="soft" icon="upload" loading={logo.isPending} onClick={() => logoRef.current?.click()}>{t("chooseLogo")}</Button></>) : null}
                </div>
                <p className={`${s.small} ${s.muted}`}>{t("logoHelp")}</p>
              </Panel>
              {canEdit ? <div className={s.formActions}><Button type="submit" loading={save.isPending}>{tc("save")}</Button></div> : null}
              <Policies canEdit={canEdit} />
            </form>
          ) : null}
        </QueryBoundary>
        <aside className={s.stack}>
          <SetupChecklist />
          {p?.missing?.length ? <Panel title={t("missing")} id="bz-missing"><ul className={s.chk}>{p.missing.map((m) => <li key={m}><span className={s.chkI}>!</span>{m}</li>)}</ul></Panel> : null}
        </aside>
      </div>
      <span className={s.sr}>{bi(p?.trade_name)}</span>
    </div>
  );
}

function Policies({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations("staff.business");
  const tc = useTranslations("staff.common");
  const { d } = useLoc();
  const qc = useQueryClient();
  const { ok, fail } = useNotify();
  const q = useQuery({ queryKey: ["staff", "policies"], queryFn: ({ signal }) => A.listPolicies(signal) });
  const [dlg, setDlg] = useState<null | { kind: string; title_en: string; title_ar: string; body_en: string; body_ar: string; effective_from: string }>(null);
  const save = useMutation({
    mutationFn: () => A.savePolicy({ kind: dlg!.kind, title: { en: dlg!.title_en, ar: dlg!.title_ar }, body: { en: dlg!.body_en, ar: dlg!.body_ar }, effective_from: dlg!.effective_from }),
    onSuccess: () => { ok(t("policySaved")); setDlg(null); void qc.invalidateQueries({ queryKey: ["staff"] }); void qc.invalidateQueries({ queryKey: ["system"] }); },
    onError: fail,
  });
  const latest = (k: string) => (q.data ?? []).filter((x) => x.kind === k).sort((a, b) => b.version - a.version)[0];
  return (
    <Panel title={t("policies")} id="bz-pol">
      <p className={`${s.small} ${s.muted}`} style={{ marginTop: 0 }}>{t("policiesHelp")}</p>
      <ul className={s.list} style={{ margin: "0 -16px" }}>
        {["privacy", "terms", "refund"].map((k) => {
          const p = latest(k);
          return (
            <li key={k}><div className={s.grow}><b>{t(`pol_${k}` as "pol_privacy")}</b><div className={`${s.small} ${s.muted}`}>{p ? t("polVersion", { v: p.version, date: d(p.effective_from) }) : t("polNone")}</div></div>
              {p ? <Badge tone="ok">{t("polPublished")}</Badge> : <Badge tone="warn">{t("polMissing")}</Badge>}
              {canEdit ? <Button type="button" size="sm" variant="soft" onClick={() => setDlg({ kind: k, title_en: p?.title.en ?? "", title_ar: p?.title.ar ?? "", body_en: p?.body.en ?? "", body_ar: p?.body.ar ?? "", effective_from: new Date().toISOString().slice(0, 10) })}>{p ? t("newVersion") : t("write")}</Button> : null}</li>
          );
        })}
      </ul>
      <Dialog open={!!dlg} onClose={() => setDlg(null)} title={dlg ? t(`pol_${dlg.kind}` as "pol_privacy") : ""} description={t("newVersionHelp")} wide
        footer={<><Button type="button" variant="ghost" onClick={() => setDlg(null)}>{tc("cancel")}</Button><Button type="button" loading={save.isPending} disabled={!dlg || !dlg.title_en.trim() || !dlg.body_en.trim()} onClick={() => save.mutate()}>{t("publish")}</Button></>}>
        {dlg ? (
          <div className={s.form}>
            <div className={s.fgrid}>
              <Input label={t("titleEn")} value={dlg.title_en} onChange={(e) => setDlg({ ...dlg, title_en: e.target.value })} required />
              <Input label={t("titleAr")} dir="rtl" value={dlg.title_ar} onChange={(e) => setDlg({ ...dlg, title_ar: e.target.value })} />
              <Textarea label={t("bodyEn")} rows={6} value={dlg.body_en} onChange={(e) => setDlg({ ...dlg, body_en: e.target.value })} required />
              <Textarea label={t("bodyAr")} rows={6} dir="rtl" value={dlg.body_ar} onChange={(e) => setDlg({ ...dlg, body_ar: e.target.value })} />
              <Input label={t("effectiveFrom")} type="date" value={dlg.effective_from} onChange={(e) => setDlg({ ...dlg, effective_from: e.target.value })} required />
              <Select label={t("kind")} value={dlg.kind} disabled onChange={() => undefined} options={[{ value: dlg.kind, label: t(`pol_${dlg.kind}` as "pol_privacy") }]} />
            </div>
          </div>
        ) : null}
      </Dialog>
    </Panel>
  );
}
