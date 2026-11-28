"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon, type IconName } from "@/components/ui/icons";
import { Textarea } from "@/components/ui/forms/Input";
import { SkeletonList } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import type { Tone } from "@/config/constants";
import { isApiError } from "@/lib/api/errors";
import { formatDate, formatNumber } from "@/lib/format";
import { pick, type Locale, type Localized } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";
import { setIncludeDemo } from "./api";
import { can, type StaffPerm } from "./perms";
import s from "./staff.module.css";

export { s as css };

export function useLoc() {
  const locale = useLocale() as Locale;
  return {
    locale,
    bi: (v: Localized | string | null | undefined) => (typeof v === "string" ? v : pick(v ?? undefined, locale)),
    n: (v: number) => formatNumber(v, locale),
    d: (iso: string | null | undefined) => (iso ? formatDate(iso, locale) : "-"),
  };
}
export function useCan(perm: StaffPerm): boolean {
  const { roles } = useAuth();
  return can(roles, perm);
}
/** Staff lists hide demo rows unless asked: mirror the system status once. */
export function useDemoScope(demo: boolean | undefined) {
  useEffect(() => { setIncludeDemo(!!demo); }, [demo]);
}
export function errorText(e: unknown, fallback: string): string {
  if (isApiError(e)) {
    const f = e.fields ? Object.values(e.fields).flat().filter(Boolean).join(" ") : "";
    return f ? `${e.message} ${f}` : e.message;
  }
  return fallback;
}
export function useNotify() {
  const toast = useToast();
  const t = useTranslations("staff.common");
  return { ok: (m: string) => toast.success(m), fail: (e: unknown) => toast.error(t("failed"), errorText(e, t("failedText"))) };
}

export function PageHead({ title, sub, actions, crumbs }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; crumbs?: { label: string; href?: string }[] }) {
  const t = useTranslations("common");
  return (
    <div>
      {crumbs ? (
        <nav className={s.crumbs} aria-label={t("breadcrumbs")}>
          {crumbs.map((c, i) => (
            <span key={i}>
              {i > 0 ? " / " : ""}
              {c.href ? <Link href={c.href}>{c.label}</Link> : c.label}
            </span>
          ))}
        </nav>
      ) : null}
      <div className={s.head}>
        <div>
          <h1>{title}</h1>
          {sub ? <p>{sub}</p> : null}
        </div>
        {actions ? <div className={s.actions}>{actions}</div> : null}
      </div>
    </div>
  );
}

export function Panel({ title, right, flush, children, id, className }: { title?: ReactNode; right?: ReactNode; flush?: boolean; children: ReactNode; id?: string; className?: string }) {
  return (
    <section className={cx(s.panel, flush && s.flush, className)} aria-labelledby={title && id ? id : undefined}>
      {title || right ? (
        <header className={s.ph}>
          {title ? <h2 id={id}>{title}</h2> : <span />}
          {right ? <div className={s.phr}>{right}</div> : null}
        </header>
      ) : null}
      {flush ? children : <div className={s.body}>{children}</div>}
    </section>
  );
}

export function Kpi({ label, value, sub, tone, href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "ok" | "bad" | "warn" | "gold"; href?: string }) {
  const body = (
    <>
      <span className={s.kpiL}>{label}</span>
      <span className={s.kpiV}>{value}</span>
      {sub ? <span className={s.kpiS}>{sub}</span> : null}
    </>
  );
  return href ? (
    <Link href={href} className={cx(s.kpi, tone && s[tone])}>{body}</Link>
  ) : (
    <div className={cx(s.kpi, tone && s[tone])}>{body}</div>
  );
}

export function Callout({ tone, icon = "alert", children }: { tone?: "warn" | "info" | "bad" | "ok"; icon?: IconName; children: ReactNode }) {
  return (
    <div className={cx(s.callout, tone && s[tone])} role={tone === "bad" ? "alert" : undefined}>
      <Icon name={icon} size={16} />
      <span>{children}</span>
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div className={s.seg} role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function ScoreBar({ value }: { value: number }) {
  const { n } = useLoc();
  const tone = value >= 85 ? "ok" : value >= 70 ? "warn" : "bad";
  return (
    <span className={s.score}>
      <i className={cx(s.bar, s[tone])}>
        <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </i>
      <b className={s.num}>{n(value)}</b>
    </span>
  );
}
export function ScoreRing({ value, size = 56 }: { value: number; size?: number }) {
  const { n } = useLoc();
  const r = 15.5, c = 2 * Math.PI * r;
  const tone = value >= 85 ? "ok" : value >= 70 ? "warn" : "bad";
  return (
    <span className={cx(s.ring, s[tone])} style={{ ["--s" as string]: `${size}px` }}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r={r} fill="none" stroke="var(--bg-2)" strokeWidth="3.2" />
        <circle cx="18" cy="18" r={r} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 18 18)" />
      </svg>
      <b className={s.num}>{n(value)}</b>
    </span>
  );
}
export function StageDots({ stage, label }: { stage: number; label?: string }) {
  const { n } = useLoc();
  return (
    <span title={label}>
      <span className={s.dots} aria-hidden="true">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <i key={i} className={i < stage ? s.d : i === stage ? s.n : undefined} />
        ))}
      </span>
      <small className={cx(s.muted, s.num)}>{n(stage)}/{n(6)}</small>
    </span>
  );
}

const DAY_TONE = (d: number): Tone => (d <= 7 ? "bad" : d <= 30 ? "warn" : d <= 60 ? "info" : "ok");
export function DaysChip({ days }: { days: number }) {
  const t = useTranslations("staff.common");
  return <Badge tone={DAY_TONE(days)}>{days < 0 ? t("expiredAgo", { n: -days }) : days === 0 ? t("today") : t("daysN", { n: days })}</Badge>;
}

const STATUS_TONE: Record<string, Tone> = { "needs-docs": "warn", "in-progress": "info", waiting: "info", ready: "ok", done: "ok", "on-hold": "bad" };
export function ReqStatus({ status }: { status: string }) {
  const t = useTranslations("status.request");
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{t(status as "done")}</Badge>;
}
const DOC_TONE: Record<string, Tone> = { requested: "neutral", uploaded: "info", under_review: "info", approved: "ok", rejected: "bad", waived: "neutral", expired: "bad" };
export function DocStatus({ status }: { status: string }) {
  const t = useTranslations("status.document");
  return <Badge tone={DOC_TONE[status] ?? "neutral"}>{t(status as "approved")}</Badge>;
}
export function PriorityChip({ priority }: { priority: string }) {
  const t = useTranslations("staff.common");
  if (priority === "normal") return null;
  return <Badge tone={priority === "urgent" ? "bad" : "warn"}>{t(`priority_${priority}` as "priority_urgent")}</Badge>;
}

export function QueryBoundary({ q, rows, empty, children, label }: { q: { isLoading: boolean; isError: boolean; refetch: () => unknown }; rows?: number; empty?: ReactNode; children: ReactNode; label?: string }) {
  const t = useTranslations("staff.common");
  if (q.isLoading) return <SkeletonList rows={rows ?? 4} label={label ?? t("loading")} />;
  if (q.isError) return <EmptyState icon="alert" title={t("loadError")} text={t("loadErrorText")} action={<Button variant="soft" onClick={() => void q.refetch()}>{t("retry")}</Button>} />;
  if (empty) return <>{empty}</>;
  return <>{children}</>;
}

/** A dialog that needs a reason (reject, waive, withdraw, escalate...). The confirm button stays disabled until the reason is long enough. */
export function ReasonDialog({ open, onClose, title, description, label, confirmLabel, minLength = 3, danger, onConfirm, extra }: {
  open: boolean; onClose: () => void; title: string; description?: string; label: string; confirmLabel: string; minLength?: number; danger?: boolean; extra?: ReactNode;
  onConfirm: (text: string) => Promise<unknown> | void;
}) {
  const t = useTranslations("common");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setText(""); }, [open]);
  const go = async () => {
    setBusy(true);
    try { await onConfirm(text.trim()); onClose(); } catch { /* the caller toasts the error and keeps the dialog open */ } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} dismissOnScrim={false}
      footer={<><Button variant="ghost" onClick={onClose}>{t("close")}</Button><Button variant={danger ? "danger" : "primary"} loading={busy} disabled={text.trim().length < minLength} onClick={() => void go()}>{confirmLabel}</Button></>}>
      <div className={s.form}>
        {extra}
        <Textarea label={label} value={text} onChange={(e) => setText(e.target.value)} rows={3} required />
      </div>
    </Dialog>
  );
}

export function Bubble({ text, channel }: { text: string; channel: "whatsapp" | "email" | "sms" }) {
  const t = useTranslations("staff.common");
  return (
    <div className={cx(s.wa, channel === "email" && s.em)}>
      <div className={s.waH}>
        <Icon name={channel === "email" ? "mail" : "whatsapp"} size={14} />
        {channel === "email" ? t("emailPreview") : channel === "sms" ? "SMS" : "WhatsApp"}
      </div>
      <p dir="auto">{text}</p>
    </div>
  );
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadFile(name: string, mime: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Small controlled helper for tables with client-side sort. */
export function useSort<T>(rows: T[], accessors: Record<string, (r: T) => string | number>, initial?: { key: string; dir: 1 | -1 }) {
  const [sort, setSort] = useState(initial ?? null);
  const sorted = (() => {
    if (!sort) return rows;
    const f = accessors[sort.key];
    if (!f) return rows;
    return rows.slice().sort((a, b) => {
      const x = f(a), y = f(b);
      return (typeof x === "string" && typeof y === "string" ? x.localeCompare(y) : Number(x) - Number(y)) * sort.dir;
    });
  })();
  const toggle = (key: string) => setSort((c) => (c && c.key === key ? { key, dir: (c.dir * -1) as 1 | -1 } : { key, dir: 1 }));
  return { sorted, sort, toggle };
}
export function Th({ k, sort, onSort, children, end }: { k: string; sort: { key: string; dir: 1 | -1 } | null; onSort: (k: string) => void; children: ReactNode; end?: boolean }) {
  return (
    <th scope="col" className={end ? s.end : undefined} aria-sort={sort?.key === k ? (sort.dir > 0 ? "ascending" : "descending") : "none"}>
      <button type="button" className={s.thb} onClick={() => onSort(k)}>
        {children}
        {sort?.key === k ? <span aria-hidden="true">{sort.dir > 0 ? "▲" : "▼"}</span> : null}
      </button>
    </th>
  );
}
