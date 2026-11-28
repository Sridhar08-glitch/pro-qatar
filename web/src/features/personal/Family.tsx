"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/components/auth/AuthProvider";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import type { FamilyMember } from "@/lib/api/types";
import { isValidQid } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import * as p from "./api";
import { useCat, useFamily, useVault } from "./hooks";
import { OcrScan } from "./OcrScan";
import { ReminderControls } from "./Reminders";
import { Avatar, Chip, DaysBadge, EmptyBlock, ErrorBlock, Foot, Ico, IdCard, PageHead, Sheet, SkeletonView, urgOf } from "./ui";
import { formatDate } from "@/lib/format";
import { useDaysText } from "./DocParts";

const RELATIONS = ["spouse", "child", "parent", "other"] as const;

function MemberSheet({ member, onClose }: { member?: FamilyMember; onClose: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState(member ? (typeof member.name === "string" ? member.name : member.name.en) : "");
  const [nameAr, setNameAr] = useState(member && typeof member.name !== "string" ? member.name.ar : "");
  const [relation, setRelation] = useState<string>(member?.relation ?? "spouse");
  const [nationality, setNationality] = useState(member?.nationality ?? "");
  const [qid, setQid] = useState((member as (FamilyMember & { qid_number?: string }) | undefined)?.qid_number ?? "");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), name_ar: nameAr.trim() || undefined, relation, nationality: nationality.trim() || undefined, qid_number: qid.trim() || undefined };
      return member ? p.updateFamily(member.id, body) : p.createFamily(body);
    },
    onSuccess: () => {
      for (const k of ["family", "radar", "vault"]) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(member ? t("fam.saved") : t("fam.added", { name: name.trim() }));
      onClose();
    },
    onError: (e) => setErrs({ ...fieldErrors(e), _form: isApiError(e) ? e.message : t("common.failed") }),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (name.trim().length < 3) next.name = t("fam.nameError");
    if (qid.trim() && !isValidQid(qid.trim())) next.qid_number = t("fam.qidError");
    setErrs(next);
    if (Object.keys(next).length === 0) save.mutate();
  };
  const field = (k: string, label: string, inner: React.ReactNode, hint?: string) => (
    <label className={`field ${errs[k] ? "invalid" : ""}`}>
      <span>{label}</span>
      {inner}
      {hint ? <span className="hint">{hint}</span> : null}
      {errs[k] ? <span className="err" role="alert" style={{ display: "block" }}>{errs[k]}</span> : null}
    </label>
  );
  return (
    <Sheet title={member ? t("fam.editTitle") : t("fam.addTitle")} onClose={onClose}>
      {!member ? (
        <OcrScan
          onResult={(r) => {
            if (r.name) setName(r.name);
            if (r.qid) setQid(r.qid);
          }}
        />
      ) : null}
      <form className="formgrid" onSubmit={submit} noValidate>
        {field("name", t("fam.fullName"), <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" data-autofocus aria-invalid={!!errs.name} />)}
        {field("name_ar", t("fam.fullNameAr"), <input className="input" value={nameAr} onChange={(e) => setNameAr(e.target.value)} dir="rtl" autoComplete="off" />)}
        {field(
          "relation",
          t("fam.relation"),
          <select className="input" value={relation} onChange={(e) => setRelation(e.target.value)}>
            {RELATIONS.map((r) => (
              <option key={r} value={r}>
                {t(`fam.rel.${r}`)}
              </option>
            ))}
          </select>,
        )}
        {field("nationality", t("fam.nationality"), <input className="input" value={nationality} onChange={(e) => setNationality(e.target.value)} autoComplete="off" />)}
        {field("qid_number", t("fam.qid"), <input className="input" value={qid} onChange={(e) => setQid(e.target.value.replace(/\D/g, "").slice(0, 11))} inputMode="numeric" dir="ltr" style={{ textAlign: "start" }} autoComplete="off" aria-invalid={!!errs.qid_number} />, t("fam.qidHint"))}
        {errs._form ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{errs._form}</b></div></div> : null}
        <button className="btn primary lg block" type="submit" disabled={save.isPending}>
          {save.isPending ? t("common.saving") : member ? t("common.save") : t("fam.add")}
        </button>
      </form>
      <span className="sr-only">{locale}</span>
    </Sheet>
  );
}

function RemoveSheet({ member, onClose }: { member: FamilyMember; onClose: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: () => p.deleteFamily(member.id),
    onSuccess: () => {
      for (const k of ["family", "radar", "vault"]) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(t("fam.removed"));
      onClose();
    },
    onError: () => toast.error(t("common.failed")),
  });
  return (
    <Sheet title={t("fam.removeTitle")} onClose={onClose}>
      <p>{t("fam.removeText", { name: pick(member.name, locale) })}</p>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onClose}>{t("common.cancel")}</button>
        <button type="button" className="btn primary" onClick={() => del.mutate()} disabled={del.isPending}>{t("fam.remove")}</button>
      </div>
    </Sheet>
  );
}

function WorstChip({ days }: { days: number | null }) {
  const t = useTranslations("personal");
  if (days === null) return null;
  const u = urgOf(days);
  return <Chip tone={u.k}>{days < 0 ? t("days.expired") : u.k === "bad" ? t("docs.urgent") : u.k === "warn" ? t("docs.soon") : u.k === "info" ? t("docs.planAhead") : t("docs.allGood")}</Chip>;
}

function FamDocRow({ code, name, days, date }: { code: string; name: string; days: number | null; date: string | null }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const daysText = useDaysText();
  const u = days !== null ? urgOf(days) : null;
  const pct = days === null ? 0 : Math.max(4, Math.min(100, 100 - (Math.min(Math.max(days, 0), 365) / 365) * 100));
  return (
    <Link className={`drow ${u?.c ?? ""}`} href="/me/documents" style={{ textDecoration: "none" }}>
      <IdCard type={code} />
      <div className="grow">
        <div className="t">{name}</div>
        <div className="s">{days !== null ? `${daysText(days)}${date ? ` · ${formatDate(date, locale)}` : ""}` : t("docs.noExpiry")}</div>
        {days !== null ? <div className="bar-u"><i style={{ width: `${pct}%` }} /></div> : null}
      </div>
      {days !== null ? <DaysBadge days={days} /> : null}
    </Link>
  );
}

/** Family: each member with their documents and expiry, apply for them, add/edit/remove, and per-person reminders (their own setting, else the account default). */
export function Family() {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const { user } = useAuth();
  const family = useFamily();
  const { cat } = useCat();
  const [sheet, setSheet] = useState<null | { kind: "edit"; member?: FamilyMember } | { kind: "remove"; member: FamilyMember } | { kind: "remind"; member: FamilyMember } | { kind: "manage"; member: FamilyMember }>(null);
  const docName = (code: string) => pick(cat?.document_types.find((d) => d.code === code)?.name, locale) || code;
  const members = family.data ?? [];
  const vault = useVault();
  const mine = (vault.data ?? []).filter((d) => d.family_member_id === null).sort((a, b) => (a.days_left ?? 99999) - (b.days_left ?? 99999));
  return (
    <>
      <PageHead title={t("fam.title")} lead={t("fam.lead")} />
      {family.isLoading ? <SkeletonView label={t("common.loading")} /> : null}
      {family.isError ? <ErrorBlock title={t("common.loadErrorTitle")} text={t("common.loadError")} onRetry={() => void family.refetch()} /> : null}
      {family.isSuccess ? (
        <section className="card" style={{ marginBottom: 12 }}>
          <div className="member">
            <Avatar name={user?.name ?? ""} />
            <div className="grow">
              <div style={{ fontWeight: 700, fontSize: 16 }}>{user?.name}</div>
              <div className="small muted">{t("fam.you")}</div>
            </div>
            <WorstChip days={mine.find((d) => d.days_left !== null)?.days_left ?? null} />
          </div>
          <div className="mem-docs">
            {mine.length === 0 ? <p className="small muted" style={{ padding: "8px 0" }}>{t("fam.noDocs")}</p> : null}
            {mine.map((d) => <FamDocRow key={d.id} code={d.document_type} name={docName(d.document_type)} days={d.days_left} date={d.expiry_date} />)}
          </div>
        </section>
      ) : null}
      {family.isSuccess && members.length === 0 ? <EmptyBlock icon="users" tone="gold" title={t("fam.emptyTitle")} text={t("fam.emptyText")} /> : null}
      {members.map((m) => {
        const docs = [...(m.documents ?? [])].sort((a, b) => (a.days_left ?? 99999) - (b.days_left ?? 99999));
        const worst = docs.find((d) => d.days_left !== null)?.days_left ?? null;
        return (
          <section className="card" style={{ marginBottom: 12 }} key={m.id} data-testid={`member-${m.id}`}>
            <div className="member">
              <Avatar name={pick(m.name, locale)} />
              <div className="grow">
                <div style={{ fontWeight: 700, fontSize: 16 }}>{pick(m.name, locale)}</div>
                <div className="small muted">{t(`fam.rel.${m.relation}`)}</div>
              </div>
              <WorstChip days={worst} />
            </div>
            <div className="mem-docs">
              {docs.length === 0 ? <p className="small muted" style={{ padding: "8px 0" }}>{t("fam.noDocs")}</p> : null}
              {docs.map((d) => <FamDocRow key={d.id} code={d.document_type} name={docName(d.document_type)} days={d.days_left} date={d.expiry_date} />)}
            </div>
            <div style={{ padding: "4px 16px 16px", display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link className="btn soft" style={{ flex: "1 1 0" }} href={`/me/apply?for=${m.id}`}>
                <Icon name="plus" size={18} /> {t("fam.applyFor", { name: pick(m.name, locale).split(" ")[0] ?? "" })}
              </Link>
              <button type="button" className="ibtn" style={{ border: "1px solid var(--line-strong)" }} onClick={() => setSheet({ kind: "manage", member: m })} aria-label={t("rem.more", { name: pick(m.name, locale) })} data-testid={`manage-${m.id}`}>
                <Icon name="more" size={20} />
              </button>
            </div>
          </section>
        );
      })}
      <button type="button" className="btn primary lg block" onClick={() => setSheet({ kind: "edit" })} data-testid="add-family">
        <Icon name="plus" size={20} /> {t("fam.add")}
      </button>
      <div className="card pad" style={{ marginTop: 14 }}>
        <div className="row">
          <Ico name="users" tone="gold" />
          <div className="grow">
            <b>{t("fam.visaTitle")}</b>
            <div className="small muted">{t("fam.visaText")}</div>
          </div>
          <Link className="btn sm ghost" href="/me/apply?service=family-visa">{t("common.start")}</Link>
        </div>
      </div>
      <Foot />
      {sheet?.kind === "edit" ? <MemberSheet member={sheet.member} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === "manage" ? (
        <Sheet title={pick(sheet.member.name, locale)} onClose={() => setSheet(null)}>
          <div className="stack">
            <button type="button" className="btn ghost block" onClick={() => setSheet({ kind: "remind", member: sheet.member })} data-testid={`remind-${sheet.member.id}`}>
              <Icon name="bell" size={18} /> {t("rem.reminders")}
            </button>
            <button type="button" className="btn ghost block" onClick={() => setSheet({ kind: "edit", member: sheet.member })}>{t("common.edit")}</button>
            <button type="button" className="btn ghost block" onClick={() => setSheet({ kind: "remove", member: sheet.member })}>{t("fam.remove")}</button>
          </div>
        </Sheet>
      ) : null}
      {sheet?.kind === "remind" ? (
        <Sheet title={t("rem.familyTitle", { name: pick(sheet.member.name, locale) })} onClose={() => setSheet(null)}>
          <p className="small muted" style={{ marginTop: -6 }}>{t("rem.familyText")}</p>
          <ReminderControls target={{ kind: "family", id: sheet.member.id }} />
        </Sheet>
      ) : null}
      {sheet?.kind === "remove" ? <RemoveSheet member={sheet.member} onClose={() => setSheet(null)} /> : null}
    </>
  );
}
